import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

// Apply Ledgrly brand emerald gradient tokens (#065F46, #10B981, #34D399)
(() => {
  const root = document.documentElement;
  root.style.setProperty('--grad-a', '163 88% 20%');
  root.style.setProperty('--grad-b', '160 84% 39%');
  root.style.setProperty('--grad-c', '158 64% 52%');
})();

createRoot(document.getElementById("root")!).render(<App />);


// PWA registration — guarded so it never runs inside the Lovable preview iframe.
const isInIframe = (() => {
  try { return window.self !== window.top; } catch { return true; }
})();

const host = window.location.hostname;
const isPreviewHost =
  host.includes("id-preview--") ||
  host.includes("lovableproject.com") ||
  host.includes("lovable.app") && host.includes("preview");

if (isPreviewHost || isInIframe) {
  // Make sure no stale SW lingers in dev/preview
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister())).catch(() => {});
  }
} else if ("serviceWorker" in navigator) {
  // Production: register SW with auto-update behaviour
  import("virtual:pwa-register").then(({ registerSW }) => {
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        import("sonner").then(({ toast }) => {
          toast("New Ledgrly update available", {
            duration: 15000,
            action: {
              label: "Reload",
              onClick: () => updateSW(true),
            },
          });
        }).catch(() => updateSW(true));
      },
      onOfflineReady() {
        // no-op
      },
    });
  }).catch(() => {});
}
