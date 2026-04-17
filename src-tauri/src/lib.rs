mod ia;

use ia::IaClient;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(IaClient::new())
        .invoke_handler(tauri::generate_handler![
            ia::ia_metadata,
            ia::ia_search,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
