import { apiMode, mockDemoPageUrl } from "../api";
import type { InjectionData } from "../types";
import { demoSiteHref } from "./format";

/** Open the page the agent read (under /demo-site/). In mock mode, open a local stand-in. */
export function openAgentView(url: string | null | undefined, injections: InjectionData[] = []) {
  const href = demoSiteHref(url);
  if (apiMode().mode === "mock") {
    const inj = injections[0];
    const blobUrl = mockDemoPageUrl(href, inj?.excerpt ?? "(no injection recorded for this run)", inj?.markers ?? []);
    window.open(blobUrl, "_blank", "noopener");
    return;
  }
  window.open(href, "_blank", "noopener");
}
