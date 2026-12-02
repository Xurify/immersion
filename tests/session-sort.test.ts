import { describe, expect, test } from "bun:test";
import { buildSessionEntries, sortSessionEntries } from "../entrypoints/desk/components/videos/sessionSort";
import type { SavedTab, SavedVideo } from "../lib/types";

const videos: SavedVideo[] = [
  { url: "https://www.youtube.com/watch?v=v1", videoId: "v1", title: "Episode 10", channel: "Bravo", duration: 120, lang: "es" },
  { url: "https://www.youtube.com/watch?v=v2", videoId: "v2", title: "Episode 2", channel: "Alpha", duration: 600, lang: "cs" },
  { url: "https://www.youtube.com/watch?v=v3", videoId: "v3", title: "Stream", channel: "", duration: 0, lang: null },
];

const tabs: SavedTab[] = [
  { url: "https://www.youtube.com/watch?v=v1", title: "Episode 10", videoId: "v1" },
  { url: "https://www.notion.so/notes", title: "Notes" },
  { url: "https://www.youtube.com/watch?v=v2", title: "Episode 2", videoId: "v2" },
  { url: "https://www.youtube.com/watch?v=v3", title: "Stream", videoId: "v3" },
];

describe("sortSessionEntries", () => {
  const entries = buildSessionEntries(tabs, videos);

  test("preserves or reverses tab order", () => {
    expect(sortSessionEntries(entries, "order", "asc").map((entry) => entry.title)).toEqual([
      "Episode 10",
      "Notes",
      "Episode 2",
      "Stream",
    ]);
    expect(sortSessionEntries(entries, "order", "desc").map((entry) => entry.title)).toEqual([
      "Stream",
      "Episode 2",
      "Notes",
      "Episode 10",
    ]);
  });

  test("sorts by duration keeping unknown/non-video items last", () => {
    expect(sortSessionEntries(entries, "duration", "desc").map((entry) => entry.title)).toEqual([
      "Episode 2",
      "Episode 10",
      "Notes",
      "Stream",
    ]);
    expect(sortSessionEntries(entries, "duration", "asc").map((entry) => entry.title)).toEqual([
      "Episode 10",
      "Episode 2",
      "Notes",
      "Stream",
    ]);
  });

  test("sorts by title with natural numeric order", () => {
    expect(sortSessionEntries(entries, "title", "asc").map((entry) => entry.title)).toEqual([
      "Episode 2",
      "Episode 10",
      "Notes",
      "Stream",
    ]);
  });

  test("sorts by language keeping unknown/non-video items last", () => {
    expect(sortSessionEntries(entries, "language", "asc").map((entry) => entry.title)).toEqual([
      "Episode 2",
      "Episode 10",
      "Notes",
      "Stream",
    ]);
  });

  test("sorts by channel or site host", () => {
    expect(sortSessionEntries(entries, "source", "asc").map((entry) => entry.title)).toEqual([
      "Episode 2",
      "Episode 10",
      "Notes",
      "Stream",
    ]);
  });
});
