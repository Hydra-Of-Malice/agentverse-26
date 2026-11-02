import { createRoot } from "react-dom/client";
import "@fontsource-variable/bricolage-grotesque/standard.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import "@fontsource/kalam/400.css";
import "@fontsource/kalam/700.css";
import "@fontsource/tiro-devanagari-hindi/400.css";
import "./styles/base.css";
import "./styles/sections.css";
import "./styles/play.css";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(<App />);
