import type { SavedTab, SavedVideo } from "../../../../lib/types";
import type { SortDirection } from "./sort";

export type SessionItemSortKey = "order" | "duration" | "title" | "language" | "source";
export type SessionViewMode = "grid" | "list";

export interface SessionItemEntry {
  url: string;
  title: string;
  video?: SavedVideo;
  index: number;
}

const VIEW_MODE_KEY = "immersion:session-view";

export const SESSION_SORT_OPTIONS: { id: SessionItemSortKey; label: string }[] = [
  { id: "order", label: "Tab order" },
  { id: "duration", label: "Length" },
  { id: "title", label: "Title" },
  { id: "language", label: "Language" },
  { id: "source", label: "Channel / site" },
];

export function defaultSessionSortDirection(key: SessionItemSortKey): SortDirection {
  return key === "duration" ? "desc" : "asc";
}

export function loadSessionViewMode(): SessionViewMode {
  try {
    return localStorage.getItem(VIEW_MODE_KEY) === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
}

export function saveSessionViewMode(mode: SessionViewMode): void {
  try {
    localStorage.setItem(VIEW_MODE_KEY, mode);
  } catch {
    // Storage unavailable.
  }
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function compareText(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

export function buildSessionEntries(
  items: readonly (SavedTab | SavedVideo)[],
  videos: readonly SavedVideo[],
): SessionItemEntry[] {
  const videoById = new Map(videos.map((video) => [video.videoId, video]));
  return items.map((item, index) => {
    const videoId = "videoId" in item ? item.videoId : undefined;
    const video = videoId ? videoById.get(videoId) : undefined;
    return {
      url: item.url,
      title: item.title || item.url,
      video,
      index,
    };
  });
}

export function sortSessionEntries(
  entries: readonly SessionItemEntry[],
  key: SessionItemSortKey,
  direction: SortDirection,
): SessionItemEntry[] {
  const list = [...entries];
  if (key === "order") {
    return direction === "asc" ? list : list.reverse();
  }

  const sign = direction === "asc" ? 1 : -1;

  if (key === "duration") {
    return list.sort((a, b) => {
      const da = a.video?.duration ?? 0;
      const db = b.video?.duration ?? 0;
      if (da <= 0 && db <= 0) return a.index - b.index;
      if (da <= 0) return 1;
      if (db <= 0) return -1;
      return (da - db) * sign || a.index - b.index;
    });
  }

  if (key === "language") {
    return list.sort((a, b) => {
      const la = a.video?.lang ?? "";
      const lb = b.video?.lang ?? "";
      if (!la && !lb) return a.index - b.index;
      if (!la) return 1;
      if (!lb) return -1;
      return compareText(la, lb) * sign || a.index - b.index;
    });
  }

  if (key === "source") {
    return list.sort((a, b) => {
      const sa = a.video?.channel || hostOf(a.url);
      const sb = b.video?.channel || hostOf(b.url);
      if (!sa && !sb) return a.index - b.index;
      if (!sa) return 1;
      if (!sb) return -1;
      return compareText(sa, sb) * sign || a.index - b.index;
    });
  }

  return list.sort((a, b) => compareText(a.title, b.title) * sign || a.index - b.index);
}
