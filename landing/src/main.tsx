import { createRoot } from "react-dom/client";
import "@fontsource/cal-sans/400.css";
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "@fontsource/tiro-devanagari-hindi/400.css";
import "./styles/base.css";
import "./styles/sections.css";
import "./styles/light.css";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(<App />);

// The demo API runs on an instance that sleeps when idle. Warm it while the visitor reads, so the dashboard and
// the Playground answer at once when they click through. A missing /api (static preview) is simply ignored.
void fetch("/api/health", { cache: "no-store" }).catch(() => {});
