/**
 * The Kavach dashboard ("Launch the agent"), served under /app on the same site in production. The landing dev
 * server has no /app, so `npm run dev` points at the dashboard's own dev server instead. Override either with
 * VITE_DEMO_URL, e.g. http://localhost:8765 for a local Kavach server that serves the dashboard.
 */
export const DEMO_URL =
  (import.meta.env.VITE_DEMO_URL as string | undefined)?.replace(/\/$/, "") || (import.meta.env.DEV ? "http://localhost:5173" : "/app");

export const LINKS = {
  /** Opens the Attack Lab and starts the Goa bus heist side by side. */
  demo: `${DEMO_URL}/lab?run=demo-heist`,
  dashboard: `${DEMO_URL}/`,
  attackLab: `${DEMO_URL}/lab`,
  evals: `${DEMO_URL}/evals`,
  integrate: `${DEMO_URL}/integrate`,
  repo: "https://github.com/Hydra-Of-Malice/Kavach-Agentverse2026",
  event: "https://hackindia.org/2026/agentverse-26-supported-by-openai",
  aditya: "https://github.com/Hydra-Of-Malice",
  pallab: "https://github.com/PDGamerSG",
};

/** Hacking window, from the official event page (IST). The end moved from 30 Nov to 5 Dec in the page data (checked 22 Nov 2026). */
export const HACK_START = new Date("2026-10-30T00:08:00+05:30");
export const HACK_END = new Date("2026-12-05T00:00:00+05:30");
