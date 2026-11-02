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
