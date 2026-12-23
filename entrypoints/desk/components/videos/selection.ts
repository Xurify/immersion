import { awaitingLength } from "../../../../lib/board";
import type { OpenVideo } from "../../../../lib/types";

export type SelectionState = "none" | "some" | "all";

export interface LanguageGroup {
  lang: string | null;
  videos: OpenVideo[];
  seconds: number;
  loading: number;
}

export interface GroupSelectionInfo {
  count: number;
  total: number;
  state: SelectionState;
}

/**
 * Groups `videos` by language in display order: goal languages first in goal
 * order, remaining languages by remaining time descending, unknown last.
 */
export function groupVideosByLanguage(
  videos: readonly OpenVideo[],
  goalLangs: readonly string[],
): LanguageGroup[] {
  const byLang = new Map<string | null, OpenVideo[]>();
  for (const video of videos) {
    const bucket = byLang.get(video.lang);
    if (bucket) bucket.push(video);
    else byLang.set(video.lang, [video]);
  }

  const rank = (group: LanguageGroup) => (group.lang === null ? 2 : goalLangs.includes(group.lang) ? 0 : 1);

  return [...byLang]
    .map(
      ([lang, groupVideos]): LanguageGroup => ({
        lang,
        videos: groupVideos,
        seconds: groupVideos.reduce((sum, video) => sum + (video.duration > 0 ? video.remaining : 0), 0),
        loading: groupVideos.filter(awaitingLength).length,
      }),
    )
    .sort(
      (first, second) =>
        rank(first) - rank(second) ||
        (rank(first) === 0
          ? goalLangs.indexOf(first.lang ?? "") - goalLangs.indexOf(second.lang ?? "")
          : second.seconds - first.seconds),
    );
}

/** Summarises how many of `videos` are present in `selected`. */
export function selectionState(
  selected: ReadonlySet<number>,
  videos: readonly OpenVideo[],
): GroupSelectionInfo {
  let count = 0;
  for (const video of videos) {
    if (selected.has(video.tabId)) count++;
  }
  const total = videos.length;
  const state: SelectionState = count === 0 ? "none" : count === total ? "all" : "some";
  return { count, total, state };
}

/** Returns a new selection set with `tabId` toggled. */
export function toggleVideoSelection(selected: ReadonlySet<number>, tabId: number): Set<number> {
  const next = new Set(selected);
  if (next.has(tabId)) next.delete(tabId);
  else next.add(tabId);
  return next;
}

/**
 * Toggles the contiguous range between `anchorTabId` and `targetTabId` in
 * `orderedVideos`, matching the new state of `targetTabId`.
 */
export function toggleRangeSelection(
  selected: ReadonlySet<number>,
  orderedVideos: readonly OpenVideo[],
  anchorTabId: number | null,
  targetTabId: number,
): Set<number> {
  if (anchorTabId === null) return toggleVideoSelection(selected, targetTabId);
  const anchorIndex = orderedVideos.findIndex((video) => video.tabId === anchorTabId);
  const targetIndex = orderedVideos.findIndex((video) => video.tabId === targetTabId);
  if (anchorIndex === -1 || targetIndex === -1) return toggleVideoSelection(selected, targetTabId);

  const start = Math.min(anchorIndex, targetIndex);
  const end = Math.max(anchorIndex, targetIndex);
  const shouldSelect = !selected.has(targetTabId);
  const next = new Set(selected);
  for (let index = start; index <= end; index++) {
    const video = orderedVideos[index]!;
    if (shouldSelect) next.add(video.tabId);
    else next.delete(video.tabId);
  }
  return next;
}

/** Selects all `videos` unless every one is already selected, in which case clears them. */
export function toggleGroupSelection(
  selected: ReadonlySet<number>,
  videos: readonly OpenVideo[],
): Set<number> {
  const { state } = selectionState(selected, videos);
  return setGroupSelection(selected, videos, state !== "all");
}

/** Adds or removes every video in `videos` from `selected`. */
export function setGroupSelection(
  selected: ReadonlySet<number>,
  videos: readonly OpenVideo[],
  select: boolean,
): Set<number> {
  const next = new Set(selected);
  for (const video of videos) {
    if (select) next.add(video.tabId);
    else next.delete(video.tabId);
  }
  return next;
}
