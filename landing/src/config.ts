/** Where "Launch the agent" goes: the Kavach dashboard (Attack Lab is its index page). Set VITE_DEMO_URL on deploy. */
export const DEMO_URL = (import.meta.env.VITE_DEMO_URL as string | undefined)?.replace(/\/$/, "") || "http://localhost:8765";

export const LINKS = {
  demo: DEMO_URL,
  attackLab: `${DEMO_URL}/`,
  evals: `${DEMO_URL}/evals`,
  integrate: `${DEMO_URL}/integrate`,
  repo: "https://github.com/Hydra-Of-Malice/agentverse-26",
  event: "https://hackindia.org/2026/agentverse-26-supported-by-openai",
  aditya: "https://github.com/Hydra-Of-Malice",
  pallab: "https://github.com/PDGamerSG",
};

/** Hacking window, from the official event page (IST). */
export const HACK_START = new Date("2026-10-30T00:08:00+05:30");
export const HACK_END = new Date("2026-11-30T00:08:00+05:30");
