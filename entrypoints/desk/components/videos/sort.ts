import type { OpenVideo } from "../../../../lib/types";

export type VideoSortKey = "tab" | "duration" | "remaining" | "progress" | "title" | "channel";
export type SortDirection = "asc" | "desc";

export interface VideoSortOption {
  id: VideoSortKey;
  label: string;
  defaultDirection: SortDirection;
  ascLabel: string;
  descLabel: string;
}

const DEFAULT_OPTION: VideoSortOption = {
  id: "tab",
  label: "Tab order",
  defaultDirection: "asc",
  ascLabel: "First → last",
  descLabel: "Last → first",
};

export const SORT_OPTIONS: readonly VideoSortOption[] = [
  DEFAULT_OPTION,
  { id: "duration", label: "Duration", defaultDirection: "asc", ascLabel: "Shortest", descLabel: "Longest" },
  { id: "remaining", label: "Time left", defaultDirection: "asc", ascLabel: "Least left", descLabel: "Most left" },
  { id: "progress", label: "Progress", defaultDirection: "desc", ascLabel: "Least seen", descLabel: "Most seen" },
  { id: "title", label: "Title", defaultDirection: "asc", ascLabel: "A → Z", descLabel: "Z → A" },
  { id: "channel", label: "Channel", defaultDirection: "asc", ascLabel: "A → Z", descLabel: "Z → A" },
];

const STORAGE_KEY = "videosSort";
const GROUPED_STORAGE_KEY = "videosGrouped";

function findOption(key: VideoSortKey): VideoSortOption {
  return SORT_OPTIONS.find((option) => option.id === key) ?? DEFAULT_OPTION;
}

export function defaultDirectionFor(key: VideoSortKey): SortDirection {
  return findOption(key).defaultDirection;
}

export function sortDirectionText(key: VideoSortKey, direction: SortDirection): string {
  const option = findOption(key);
  return direction === "asc" ? option.ascLabel : option.descLabel;
}

export function loadVideoSort(): { key: VideoSortKey; direction: SortDirection } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { key: "tab", direction: "asc" };
    const parsed = JSON.parse(raw) as { key?: unknown; direction?: unknown };
    const validKey = SORT_OPTIONS.some((option) => option.id === parsed.key)
      ? (parsed.key as VideoSortKey)
      : "tab";
    const validDirection: SortDirection =
      parsed.direction === "asc" || parsed.direction === "desc" ? parsed.direction : defaultDirectionFor(validKey);
    return { key: validKey, direction: validDirection };
  } catch {
    return { key: "tab", direction: "asc" };
  }
}

export function saveVideoSort(key: VideoSortKey, direction: SortDirection): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ key, direction }));
  } catch {
    // Storage blocked: the choice still applies for this session.
  }
}

export function loadVideoGrouped(): boolean {
  try {
    const raw = localStorage.getItem(GROUPED_STORAGE_KEY);
    return raw === null ? true : raw === "true";
  } catch {
    return true;
  }
}

export function saveVideoGrouped(grouped: boolean): void {
  try {
    localStorage.setItem(GROUPED_STORAGE_KEY, String(grouped));
  } catch {
    // Storage blocked: the choice still applies for this session.
  }
}

function compareText(first: string, second: string): number {
  return first.localeCompare(second, undefined, { sensitivity: "base", numeric: true });
}

function progressRatio(video: OpenVideo): number {
  return video.duration > 0 ? Math.min(1, Math.max(0, video.position / video.duration)) : 0;
}

/**
 * Returns a sorted copy of `videos` without mutating the input.
 * Videos with unknown duration (`duration <= 0`) or missing channel always sort after known ones.
 */
export function sortVideos(videos: readonly OpenVideo[], key: VideoSortKey, direction: SortDirection): OpenVideo[] {
  if (key === "tab") {
    return direction === "asc" ? [...videos] : [...videos].reverse();
  }

  const sign = direction === "asc" ? 1 : -1;
  const indexed = videos.map((video, index) => ({ video, index }));

  indexed.sort((first, second) => {
    const firstVideo = first.video;
    const secondVideo = second.video;

    if (key === "duration" || key === "remaining" || key === "progress") {
      // Keep loading or live tabs (duration <= 0) at the end regardless of direction.
      const firstKnown = firstVideo.duration > 0 ? 0 : 1;
      const secondKnown = secondVideo.duration > 0 ? 0 : 1;
      if (firstKnown !== secondKnown) return firstKnown - secondKnown;
      if (firstKnown === 1) return first.index - second.index;

      if (key === "duration") {
        const diff = firstVideo.duration - secondVideo.duration;
        return diff !== 0 ? diff * sign : first.index - second.index;
      }

      if (key === "remaining") {
        const diff = firstVideo.remaining - secondVideo.remaining;
        if (diff !== 0) return diff * sign;
        const durationDiff = firstVideo.duration - secondVideo.duration;
        return durationDiff !== 0 ? durationDiff * sign : first.index - second.index;
      }

      const diff = progressRatio(firstVideo) - progressRatio(secondVideo);
      return diff !== 0 ? diff * sign : first.index - second.index;
    }

    if (key === "channel") {
      const firstMissing = firstVideo.channel ? 0 : 1;
      const secondMissing = secondVideo.channel ? 0 : 1;
      if (firstMissing !== secondMissing) return firstMissing - secondMissing;
      const diff = compareText(firstVideo.channel, secondVideo.channel);
      return diff !== 0 ? diff * sign : first.index - second.index;
    }

    const diff = compareText(firstVideo.title, secondVideo.title);
    return diff !== 0 ? diff * sign : first.index - second.index;
  });

  return indexed.map((entry) => entry.video);
}
