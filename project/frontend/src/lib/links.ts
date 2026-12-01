/** Outbound links. VITE_SITE_URL points the "Website" link at the landing page. */
export const SITE_URL = (import.meta.env.VITE_SITE_URL as string | undefined)?.replace(/\/$/, "") || "https://agentverse26.vercel.app";
export const REPO_URL = "https://github.com/Hydra-Of-Malice/Kavach-Agentverse2026";
export const DEMO_SCENARIO = "demo-heist";
/** Where the copyable curl examples point: the page's own origin, which serves /api (Vite and Vercel proxy it). */
export const API_ORIGIN =
  typeof window !== "undefined" && /^https?:\/\//.test(window.location.origin) ? window.location.origin : "http://localhost:8765";
