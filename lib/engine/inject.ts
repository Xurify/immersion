import type { ScriptPublicPath } from "wxt/utils/inject-script";
import { LIVE_FLAG } from "./page";

type World = "MAIN" | "ISOLATED";

/** A manifest content_scripts entry; WXT writes `world` for MAIN-world scripts, which the browser typings omit. */
interface DeclaredScript {
  matches?: string[];
  js?: ScriptPublicPath[];
  world?: World;
}

const VIDEO_TAB_PATTERNS = ["https://www.youtube.com/*", "https://rutube.ru/*", "https://*.rutube.ru/*"];

function matchesUrl(patterns: string[] | undefined, url: string): boolean {
  if (!patterns?.length) return false;
  try {
    const host = new URL(url).hostname;
    return patterns.some((pattern) => {
      if (pattern.includes("youtube.com")) return host === "www.youtube.com";
      if (pattern.includes("rutube.ru")) return host === "rutube.ru" || host.endsWith(".rutube.ru");
      return false;
    });
  } catch {
    return false;
  }
}

/**
 * Loads declared video content scripts into already-open tabs, which have none
 * when the extension was installed, reloaded, or started after them.
 * `replace` also loads over a copy that is already there (after a reload, that
 * copy belongs to the old extension and is dead). MAIN scripts go first so
 * their listener is ready before an isolated script asks for metadata.
 */
export async function injectIntoVideoTabs(replace: boolean): Promise<void> {
  const entries = (browser.runtime.getManifest().content_scripts ?? []) as DeclaredScript[];
  const ordered = [
    ...entries.filter((script) => script.world === "MAIN"),
    ...entries.filter((script) => script.world !== "MAIN"),
  ];
  const tabs = await browser.tabs.query({ url: VIDEO_TAB_PATTERNS, discarded: false });
  await Promise.all(
    tabs.map(async (tab) => {
      if (tab.id === undefined || !tab.url) return;
      for (const script of ordered) {
        if (!matchesUrl(script.matches, tab.url)) continue;
        const world: World = script.world === "MAIN" ? "MAIN" : "ISOLATED";
        if (!replace && (await isRunning(tab.id, world))) continue;
        await browser.scripting.executeScript({ target: { tabId: tab.id }, world, files: script.js ?? [] }).catch(() => {});
      }
    }),
  );
}

async function isRunning(tabId: number, world: World): Promise<boolean> {
  const [result] = await browser.scripting
    .executeScript({
      target: { tabId },
      world,
      func: (flag: string) => Boolean((window as unknown as Record<string, unknown>)[flag]),
      args: [LIVE_FLAG],
    })
    .catch(() => []);
  return result?.result === true;
}
