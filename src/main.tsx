import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

// Daily-rotating dark mode gradient (7 curated palettes, one per weekday)
(() => {
  const palettes = [
    // [topLeft, topRight, bottomCenter] as HSL triples
    ['262 70% 55%', '199 89% 48%', '152 60% 52%'], // Sun: violet/cyan/emerald
    ['340 82% 60%', '24 95% 60%',  '50 95% 55%'],  // Mon: pink/orange/amber
    ['199 89% 48%', '262 70% 55%', '180 70% 50%'], // Tue: cyan/violet/teal
    ['152 60% 52%', '50 95% 55%',  '199 89% 48%'], // Wed: emerald/amber/cyan
    ['286 70% 60%', '340 82% 60%', '217 91% 60%'], // Thu: magenta/pink/blue
    ['24 95% 60%',  '0 84% 60%',   '286 70% 60%'], // Fri: orange/red/magenta
    ['217 91% 60%', '180 70% 50%', '262 70% 55%'], // Sat: blue/teal/violet
  ];
  const day = new Date().getDay();
  const [a, b, c] = palettes[day];
  const root = document.documentElement;
  root.style.setProperty('--grad-a', a);
  root.style.setProperty('--grad-b', b);
  root.style.setProperty('--grad-c', c);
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
        // skipWaiting+clientsClaim already cause auto-takeover; reload to apply at next idle moment
        updateSW(true);
      },
      onOfflineReady() {
        // no-op
      },
    });
  }).catch(() => {});
}
