import { describe, expect, test } from "bun:test";
import { buildSessionFromTabs, isSaveableTabUrl, summarizeSaveableTabs } from "../lib/engine/savedSessions";
import type { TabInfo } from "../lib/engine/tabs";
import type { Overrides, VideoMeta } from "../lib/types";

const emptyOverrides: Overrides = { videos: {}, channels: {} };

describe("isSaveableTabUrl", () => {
  test("accepts http and https URLs and rejects internal or extension pages", () => {
    expect(isSaveableTabUrl("https://www.youtube.com/watch?v=abc123def45")).toBe(true);
    expect(isSaveableTabUrl("http://localhost:3000/notes")).toBe(true);
    expect(isSaveableTabUrl("chrome-extension://daapolknohpcldepilfnocpgmmhplldb/desk.html#videos")).toBe(false);
    expect(isSaveableTabUrl("chrome://settings")).toBe(false);
    expect(isSaveableTabUrl("about:blank")).toBe(false);
    expect(isSaveableTabUrl(undefined)).toBe(false);
  });
});

describe("summarizeSaveableTabs", () => {
  test("counts videos and non-video web tabs while skipping extension tabs", () => {
    const tabs: TabInfo[] = [
      { id: 1, windowId: 1, index: 0, url: "https://www.youtube.com/watch?v=abc123def45", title: "Video 1" },
      { id: 2, windowId: 1, index: 1, url: "https://www.notion.so/my-notes", title: "Notion" },
      { id: 3, windowId: 1, index: 2, url: "chrome-extension://id/desk.html", title: "Immersion" },
      { id: 4, windowId: 1, index: 3, url: "https://rutube.ru/video/0123456789abcdef0123456789abcdef/", title: "Rutube" },
      { windowId: 1, index: 4, url: "https://example.com", title: "No tab id" },
    ];

    expect(summarizeSaveableTabs(tabs)).toEqual({ total: 3, videos: 2, other: 1 });
  });
});

describe("buildSessionFromTabs", () => {
  test("saves videos and other web tabs in window and tab order with metadata", () => {
    const tabs: TabInfo[] = [
      { id: 10, windowId: 2, index: 1, url: "https://claude.ai/chat", title: "Claude" },
      { id: 11, windowId: 1, index: 0, url: "https://www.youtube.com/watch?v=vid1", title: "(3) Hola mundo - YouTube" },
      { id: 12, windowId: 1, index: 1, url: "chrome-extension://id/desk.html", title: "Immersion" },
      { id: 13, windowId: 2, index: 0, url: "https://www.notion.so/vocab", title: "Vocab List" },
    ];
    const meta: Record<string, VideoMeta> = {
      vid1: {
        videoId: "vid1",
        title: "Hola mundo",
        channel: "Spanish Channel",
        duration: 620,
        detectedLang: "es",
      },
    };
    const overrides: Overrides = { videos: {}, channels: { "Spanish Channel": "es" } };

    const { session, tabIds } = buildSessionFromTabs(
      tabs,
      { meta, overrides },
      { id: "s1", name: "  Morning study  ", savedAt: 1700000000000 },
    );

    expect(session.name).toBe("Morning study");
    expect(tabIds).toEqual([11, 13, 10]);
    expect(session.tabs).toEqual([
      { url: "https://www.youtube.com/watch?v=vid1", title: "Hola mundo", videoId: "vid1" },
      { url: "https://www.notion.so/vocab", title: "Vocab List" },
      { url: "https://claude.ai/chat", title: "Claude" },
    ]);
    expect(session.videos).toEqual([
      {
        url: "https://www.youtube.com/watch?v=vid1",
        videoId: "vid1",
        title: "Hola mundo",
        channel: "Spanish Channel",
        duration: 620,
        lang: "es",
      },
    ]);
  });

  test("falls back to a dated session name when name is blank", () => {
    const tabs: TabInfo[] = [
      { id: 5, windowId: 1, index: 0, url: "https://example.com/article", title: "" },
    ];
    const savedAt = new Date(2026, 11, 1, 19, 20, 0).getTime();
    const { session } = buildSessionFromTabs(
      tabs,
      { meta: {}, overrides: emptyOverrides },
      { id: "s2", name: "   ", savedAt },
    );

    expect(session.name).toContain("·");
    expect(session.name).not.toContain("Session,");
    expect(session.tabs).toEqual([{ url: "https://example.com/article", title: "https://example.com/article" }]);
    expect(session.videos).toEqual([]);
  });
});
