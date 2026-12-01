import { expect, test } from "bun:test";
import {
  defaultDirectionFor,
  loadVideoSort,
  sortDirectionText,
  sortVideos,
} from "../entrypoints/desk/components/videos/sort";
import type { OpenVideo } from "../lib/types";

function makeVideo(overrides: Partial<OpenVideo> & { tabId: number }): OpenVideo {
  const duration = overrides.duration ?? 600;
  const position = overrides.position ?? 0;
  return {
    videoId: `vid-${overrides.tabId}`,
    title: `Video ${overrides.tabId}`,
    channel: `Channel ${overrides.tabId}`,
    duration,
    detectedLang: "cs",
    lang: "cs",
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

test("tab order preserves or reverses input order without mutating it", () => {
  const list = [makeVideo({ tabId: 10 }), makeVideo({ tabId: 3 }), makeVideo({ tabId: 7 })];
  expect(sortVideos(list, "tab", "asc").map((video) => video.tabId)).toEqual([10, 3, 7]);
  expect(sortVideos(list, "tab", "desc").map((video) => video.tabId)).toEqual([7, 3, 10]);
  expect(list.map((video) => video.tabId)).toEqual([10, 3, 7]);
});

test("duration sorts shortest or longest first and keeps loading tabs last", () => {
  const list = [
    makeVideo({ tabId: 1, duration: 0 }),
    makeVideo({ tabId: 2, duration: 900 }),
    makeVideo({ tabId: 3, duration: 120 }),
    makeVideo({ tabId: 4, duration: 120 }),
    makeVideo({ tabId: 5, duration: 0 }),
  ];

  expect(sortVideos(list, "duration", "asc").map((video) => video.tabId)).toEqual([3, 4, 2, 1, 5]);
  expect(sortVideos(list, "duration", "desc").map((video) => video.tabId)).toEqual([2, 3, 4, 1, 5]);
});

test("time left sorts by remaining seconds while keeping unknown durations last", () => {
  const list = [
    makeVideo({ tabId: 1, duration: 0, remaining: 0 }),
    makeVideo({ tabId: 2, duration: 600, position: 600, remaining: 0 }),
    makeVideo({ tabId: 3, duration: 1200, position: 300, remaining: 900 }),
    makeVideo({ tabId: 4, duration: 500, position: 100, remaining: 400 }),
  ];

  expect(sortVideos(list, "remaining", "asc").map((video) => video.tabId)).toEqual([2, 4, 3, 1]);
  expect(sortVideos(list, "remaining", "desc").map((video) => video.tabId)).toEqual([3, 4, 2, 1]);
});

test("progress sorts by watched fraction and keeps unknown durations last", () => {
  const list = [
    makeVideo({ tabId: 1, duration: 0, position: 0 }),
    makeVideo({ tabId: 2, duration: 1000, position: 100 }),
    makeVideo({ tabId: 3, duration: 400, position: 300 }),
    makeVideo({ tabId: 4, duration: 600, position: 0 }),
  ];

  expect(sortVideos(list, "progress", "desc").map((video) => video.tabId)).toEqual([3, 2, 4, 1]);
  expect(sortVideos(list, "progress", "asc").map((video) => video.tabId)).toEqual([4, 2, 3, 1]);
});

test("title sorts alphabetically with natural numeric order", () => {
  const list = [
    makeVideo({ tabId: 1, title: "Episode 10" }),
    makeVideo({ tabId: 2, title: "episode 2" }),
    makeVideo({ tabId: 3, title: "Alpha" }),
  ];

  expect(sortVideos(list, "title", "asc").map((video) => video.tabId)).toEqual([3, 2, 1]);
  expect(sortVideos(list, "title", "desc").map((video) => video.tabId)).toEqual([1, 2, 3]);
});

test("channel sorts alphabetically and places empty channels last", () => {
  const list = [
    makeVideo({ tabId: 1, channel: "" }),
    makeVideo({ tabId: 2, channel: "Zebra" }),
    makeVideo({ tabId: 3, channel: "alpha" }),
    makeVideo({ tabId: 4, channel: "alpha" }),
  ];

  expect(sortVideos(list, "channel", "asc").map((video) => video.tabId)).toEqual([3, 4, 2, 1]);
  expect(sortVideos(list, "channel", "desc").map((video) => video.tabId)).toEqual([2, 3, 4, 1]);
});

test("default directions and direction labels match each sort key", () => {
  expect(defaultDirectionFor("tab")).toBe("asc");
  expect(defaultDirectionFor("duration")).toBe("asc");
  expect(defaultDirectionFor("progress")).toBe("desc");
  expect(sortDirectionText("duration", "asc")).toBe("Shortest");
  expect(sortDirectionText("duration", "desc")).toBe("Longest");
  expect(sortDirectionText("progress", "desc")).toBe("Most seen");
  expect(loadVideoSort()).toEqual({ key: "tab", direction: "asc" });
});
