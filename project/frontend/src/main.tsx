import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/cal-sans/400.css";
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "@fontsource/tiro-devanagari-hindi/400.css";
import App from "./App";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
