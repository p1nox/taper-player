use std::sync::Arc;
use std::time::{Duration, Instant};

use reqwest::{Client, StatusCode};
use serde_json::Value;
use tokio::sync::{Mutex, Semaphore};
use tokio::time::sleep;

const USER_AGENT: &str =
    "TaperPlayer/0.1 (+https://github.com/mnemonica-ai/taper-player)";
const MAX_CONCURRENCY: usize = 4;
const MIN_GAP_MS: u64 = 200;
const BACKOFFS_MS: &[u64] = &[250, 1000, 4000];

pub struct IaClient {
    http: Client,
    sem: Arc<Semaphore>,
    last: Arc<Mutex<Option<Instant>>>,
}

impl IaClient {
    pub fn new() -> Self {
        let http = Client::builder()
            .user_agent(USER_AGENT)
            .timeout(Duration::from_secs(30))
            .build()
            .expect("reqwest client");
        Self {
            http,
            sem: Arc::new(Semaphore::new(MAX_CONCURRENCY)),
            last: Arc::new(Mutex::new(None)),
        }
    }

    async fn throttle(&self) {
        let mut guard = self.last.lock().await;
        if let Some(prev) = *guard {
            let elapsed = prev.elapsed();
            let min = Duration::from_millis(MIN_GAP_MS);
            if elapsed < min {
                sleep(min - elapsed).await;
            }
        }
        *guard = Some(Instant::now());
    }

    async fn get_json<U: reqwest::IntoUrl + Clone>(&self, url: U) -> Result<Value, String> {
        let _permit = self
            .sem
            .acquire()
            .await
            .map_err(|e| format!("semaphore closed: {e}"))?;

        for attempt in 0..=BACKOFFS_MS.len() {
            self.throttle().await;
            let res = self.http.get(url.clone()).send().await;
            match res {
                Ok(r) => {
                    let status = r.status();
                    if status.is_success() {
                        return r
                            .json::<Value>()
                            .await
                            .map_err(|e| format!("parse: {e}"));
                    }
                    let retryable = status == StatusCode::TOO_MANY_REQUESTS
                        || status == StatusCode::SERVICE_UNAVAILABLE
                        || status.is_server_error();
                    if retryable && attempt < BACKOFFS_MS.len() {
                        sleep(Duration::from_millis(BACKOFFS_MS[attempt])).await;
                        continue;
                    }
                    return Err(format!("archive.org HTTP {}", status.as_u16()));
                }
                Err(e) => {
                    if attempt < BACKOFFS_MS.len() {
                        sleep(Duration::from_millis(BACKOFFS_MS[attempt])).await;
                        continue;
                    }
                    return Err(format!("network: {e}"));
                }
            }
        }
        Err("exhausted retries".into())
    }
}

#[tauri::command]
pub async fn ia_metadata(
    state: tauri::State<'_, IaClient>,
    identifier: String,
) -> Result<Value, String> {
    if identifier.is_empty() || identifier.contains('/') {
        return Err("invalid identifier".into());
    }
    let url = format!("https://archive.org/metadata/{identifier}");
    state.get_json(url).await
}

#[tauri::command]
pub async fn ia_search(
    state: tauri::State<'_, IaClient>,
    query: String,
    page: u32,
) -> Result<Value, String> {
    let page = page.max(1);
    let params: &[(&str, &str)] = &[
        ("q", query.as_str()),
        ("fl[]", "identifier"),
        ("fl[]", "creator"),
        ("fl[]", "date"),
        ("fl[]", "venue"),
        ("fl[]", "coverage"),
        ("fl[]", "title"),
        ("fl[]", "format"),
        ("fl[]", "runtime"),
        ("sort[]", "date asc"),
        ("rows", "1000"),
        ("output", "json"),
    ];
    let page_str = page.to_string();
    let mut all: Vec<(&str, &str)> = params.to_vec();
    all.push(("page", page_str.as_str()));

    let url = reqwest::Url::parse_with_params("https://archive.org/advancedsearch.php", &all)
        .map_err(|e| format!("url: {e}"))?;
    state.get_json(url).await
}
