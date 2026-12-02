import { dateKey, videoIdOf } from "../format";
import type { SavedTab, SavedVideo, Session } from "../types";
import { resolveLang, type TabInfo, type TabsState } from "./tabs";
import { cleanTitle } from "./title";

/** Only standard web tabs are saved; internal and extension pages (including Immersion) stay untouched. */
export function isSaveableTabUrl(url: string | undefined): url is string {
  if (!url) return false;
  try {
    const { protocol } = new URL(url);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

function formatNumericTime(now: number): string {
  const date = new Date(now);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export function defaultSessionName(now: number = Date.now()): string {
  return `${dateKey(now)} ${formatNumericTime(now)}`;
}

export interface SaveableTabSummary {
  total: number;
  videos: number;
  other: number;
}

export function summarizeSaveableTabs(tabs: readonly TabInfo[]): SaveableTabSummary {
  let total = 0;
  let videos = 0;
  for (const tab of tabs) {
    if (tab.id === undefined || !isSaveableTabUrl(tab.url)) continue;
    total++;
    if (videoIdOf(tab.url)) videos++;
  }
  return { total, videos, other: total - videos };
}

export interface BuiltSession {
  session: Session;
  tabIds: number[];
}

export function buildSessionFromTabs(
  tabs: readonly TabInfo[],
  state: Pick<TabsState, "meta" | "overrides">,
  options: { id: string; name: string; savedAt: number },
): BuiltSession {
  const ordered = [...tabs].sort((a, b) => a.windowId - b.windowId || a.index - b.index);
  const savedTabs: SavedTab[] = [];
  const videos: SavedVideo[] = [];
  const tabIds: number[] = [];

  for (const tab of ordered) {
    if (tab.id === undefined || !isSaveableTabUrl(tab.url)) continue;
    const url = tab.url;
    const videoId = videoIdOf(url);
    tabIds.push(tab.id);

    if (videoId) {
      const meta = state.meta[videoId];
      const channel = meta?.channel ?? "";
      const detectedLang = meta?.detectedLang ?? null;
      const title = meta?.title ?? (cleanTitle(tab.title ?? "") || url);
      videos.push({
        url,
        videoId,
        title,
        channel,
        duration: meta?.duration ?? 0,
        lang: resolveLang(videoId, channel, detectedLang, state.overrides),
      });
      savedTabs.push({ url, title, videoId });
    } else {
      savedTabs.push({ url, title: tab.title?.trim() || url });
    }
  }

  const trimmedName = options.name.trim();
  return {
    session: {
      id: options.id,
      name: trimmedName || defaultSessionName(options.savedAt),
      savedAt: options.savedAt,
      videos,
      tabs: savedTabs,
    },
    tabIds,
  };
}
