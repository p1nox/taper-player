import { useEffect, useState } from "react";
import { marked } from "marked";
import { openUrl } from "@tauri-apps/plugin-opener";
import { getVersion } from "@tauri-apps/api/app";
import aboutMd from "./ui/about.md?raw";

const html = marked.parse(aboutMd, { async: false }) as string;

export function AboutDialog({ onClose }: { onClose: () => void }) {
  const [version, setVersion] = useState("");
  useEffect(() => {
    void getVersion().then(setVersion);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const onBodyClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const anchor = target.closest("a");
    if (anchor && anchor.href) {
      e.preventDefault();
      void openUrl(anchor.href);
    }
  };

  return (
    <div className="about-overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="about-dialog" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="about-dialog__close"
          aria-label="Close"
          onClick={onClose}
        >
          ×
        </button>
        <img src="/logo.png" alt="Taper Player" className="about-dialog__logo" />
        {version && <p className="about-dialog__version">v{version}</p>}
        <div
          className="about-dialog__body"
          onClick={onBodyClick}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </div>
    </div>
  );
}
