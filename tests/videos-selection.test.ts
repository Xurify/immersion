import { expect, test } from "bun:test";
import {
  groupVideosByLanguage,
  selectionState,
  setGroupSelection,
  toggleGroupSelection,
  toggleRangeSelection,
  toggleVideoSelection,
} from "../entrypoints/desk/components/videos/selection";
import type { OpenVideo } from "../lib/types";

function makeVideo(overrides: Partial<OpenVideo> & { tabId: number }): OpenVideo {
  const duration = overrides.duration ?? 600;
  const position = overrides.position ?? 0;
  return {
    videoId: `vid-${overrides.tabId}`,
    title: `Video ${overrides.tabId}`,
    channel: `Channel ${overrides.tabId}`,
    duration,
    detectedLang: "en",
    lang: "en",
    windowId: 1,
    url: `https://www.youtube.com/watch?v=vid-${overrides.tabId}`,
    position,
    remaining: overrides.remaining ?? Math.max(0, duration - position),
    playing: false,
    asleep: false,
    isShort: false,
    ...overrides,
  };
}

test("groupVideosByLanguage orders goal languages first, then others by time left, then unknown", () => {
  const videos = [
    makeVideo({ tabId: 1, lang: null, remaining: 5000 }),
    makeVideo({ tabId: 2, lang: "en", remaining: 1000 }),
    makeVideo({ tabId: 3, lang: "ja", remaining: 200 }),
    makeVideo({ tabId: 4, lang: "sk", remaining: 100 }),
    makeVideo({ tabId: 5, lang: "fr", remaining: 2000 }),
    makeVideo({ tabId: 6, lang: "en", duration: 0, remaining: 0 }),
    makeVideo({ tabId: 7, lang: "en", duration: 0, remaining: 0, isLive: true }),
  ];

  const groups = groupVideosByLanguage(videos, ["sk", "ja"]);
  expect(groups.map((group) => group.lang)).toEqual(["sk", "ja", "fr", "en", null]);
  expect(groups[3]).toMatchObject({ lang: "en", seconds: 1000, loading: 1 });
});

test("selectionState distinguishes none, some, and all", () => {
  const videos = [makeVideo({ tabId: 1 }), makeVideo({ tabId: 2 }), makeVideo({ tabId: 3 })];
  expect(selectionState(new Set(), videos)).toEqual({ count: 0, total: 3, state: "none" });
  expect(selectionState(new Set([2, 99]), videos)).toEqual({ count: 1, total: 3, state: "some" });
  expect(selectionState(new Set([1, 2, 3]), videos)).toEqual({ count: 3, total: 3, state: "all" });
});

test("toggleGroupSelection selects all from none or partial, and clears when all selected", () => {
  const english = [makeVideo({ tabId: 1, lang: "en" }), makeVideo({ tabId: 2, lang: "en" })];
  const slovak = [makeVideo({ tabId: 3, lang: "sk" })];

  // Partial English + Slovak stays intact for Slovak while completing English.
  const partial = new Set([1, 3]);
  const completed = toggleGroupSelection(partial, english);
  expect([...completed].sort()).toEqual([1, 2, 3]);

  // Clicking again clears English only, preserving Slovak.
  const clearedEnglish = toggleGroupSelection(completed, english);
  expect([...clearedEnglish]).toEqual([3]);

  // setGroupSelection explicitly selects or clears without affecting other groups.
  expect([...setGroupSelection(partial, english, false)]).toEqual([3]);
  expect([...setGroupSelection(new Set(), slovak, true)]).toEqual([3]);
});

test("toggleRangeSelection selects or deselects contiguous items in screen order", () => {
  const ordered = [makeVideo({ tabId: 10 }), makeVideo({ tabId: 20 }), makeVideo({ tabId: 30 }), makeVideo({ tabId: 40 })];

  const afterFirst = toggleVideoSelection(new Set(), 10);
  const afterShiftSelect = toggleRangeSelection(afterFirst, ordered, 10, 30);
  expect([...afterShiftSelect]).toEqual([10, 20, 30]);

  // Works backwards too and deselects when target is currently selected.
  const afterShiftDeselect = toggleRangeSelection(afterShiftSelect, ordered, 30, 20);
  expect([...afterShiftDeselect]).toEqual([10]);
});
