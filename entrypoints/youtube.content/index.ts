import { BRIDGE, captionLine } from "../../lib/engine/page";
import { mountVideoTracker } from "../../lib/engine/videoTracker";
import type { VideoMeta } from "../../lib/types";

/** The page swaps videos without a reload, so the player can report the old one for a while. */
const META_RETRY_MS = 500;
const META_TRIES = 20;

export default defineContentScript({
  matches: ["https://www.youtube.com/*"],
  main() {
    mountVideoTracker({
      findVideo: () => document.querySelector("video"),
      readCaption: () => {
        const text = captionLine([...document.querySelectorAll(".ytp-caption-segment")].map((segment) => segment.textContent));
        return text ? { text } : null;
      },
      observeCaptions: (onChange) => {
        const observer = new MutationObserver(onChange);
        observer.observe(document.body, { childList: true, subtree: true, characterData: true });
        return () => observer.disconnect();
      },
      requestMeta: (videoId, onMeta) => {
        let cancelled = false;
        let timer = 0;

        const onMessage = (event: MessageEvent) => {
          const data = event.data as { source?: string; kind?: string; meta?: VideoMeta | null } | null;
          if (cancelled || event.source !== window || data?.source !== BRIDGE || data.kind !== "meta") return;
          if (!data.meta || data.meta.videoId !== videoId) return;
          onMeta(data.meta);
        };
        window.addEventListener("message", onMessage);

        const poll = (tries = 0) => {
          if (cancelled) return;
          window.postMessage({ source: BRIDGE, kind: "request" }, "*");
          if (tries >= META_TRIES) return;
          timer = window.setTimeout(() => poll(tries + 1), META_RETRY_MS);
        };
        poll();

        return () => {
          cancelled = true;
          window.clearTimeout(timer);
          window.removeEventListener("message", onMessage);
        };
      },
      subscribeNavigation: (onNavigate) => {
        document.addEventListener("yt-navigate-finish", onNavigate);
        return () => document.removeEventListener("yt-navigate-finish", onNavigate);
      },
    });
  },
});
