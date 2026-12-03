import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { Crash } from "./Crash";
import { AppProvider } from "./store";
import "./theme.css";
import "./extra.css";
import { registerSW } from "virtual:pwa-register";

// Load new app versions by itself: check for an update whenever the app is opened
// again, and reload once the new version is ready, so nobody is stuck on an old look.
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    const check = () => { if (document.visibilityState === "visible" && navigator.onLine) reg.update().catch(() => {}); };
    document.addEventListener("visibilitychange", check);
    setInterval(check, 30 * 60 * 1000);
  },
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Crash>
      <AppProvider>
        <App />
      </AppProvider>
    </Crash>
  </React.StrictMode>,
);
