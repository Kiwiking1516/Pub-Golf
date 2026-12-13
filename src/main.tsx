import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

// Only update --app-height on resize (keyboard show/hide). Initial value comes from
// CSS 100dvh, which is correct in Capacitor WKWebView. Overriding it with
// window.innerHeight on startup can produce a smaller value and leave dead space.
window.addEventListener('resize', () => {
  const h = window.innerHeight;
  if (h > 0) document.documentElement.style.setProperty('--app-height', `${h}px`);
});

createRoot(document.getElementById("root")!).render(<App />);
