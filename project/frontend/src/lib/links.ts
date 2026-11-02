/** Outbound links. VITE_SITE_URL points the "Website" link at the landing page. */
export const SITE_URL = (import.meta.env.VITE_SITE_URL as string | undefined)?.replace(/\/$/, "") || "https://agentverse26.vercel.app";
export const REPO_URL = "https://github.com/Hydra-Of-Malice/agentverse-26";
export const DEMO_SCENARIO = "demo-heist";
