import { captionLine } from "../../lib/engine/page";
import { fetchRutubeMeta } from "../../lib/engine/rutube";
import { mountVideoTracker, type CapturedCaption } from "../../lib/engine/videoTracker";

const META_RETRY_MS = 1_500;
const META_TRIES = 4;
/** If pressed right in a gap between two cues, still catch a cue that just ended. */
const RECENT_CUE_SLACK_S = 1.5;

function isVisibleInViewport(element: HTMLVideoElement): boolean {
  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight;
}

function findActiveRutubeVideo(): HTMLVideoElement | null {
  const videos = [...document.querySelectorAll("video")];
  return (
    videos.find((element) => !element.paused && !element.ended && isVisibleInViewport(element)) ??
    videos.find((element) => isVisibleInViewport(element)) ??
    videos[0] ??
    null
  );
}

function stripCueMarkup(raw: string): string {
  return raw.replace(/<[^>]+>/g, " ");
}

function readRutubeCaption(video: HTMLVideoElement): CapturedCaption | null {
  const tracks = [...(video.textTracks ?? [])];
  if (tracks.length === 0) return null;

  const sorted = [
    ...tracks.filter((track) => track.mode === "showing"),
    ...tracks.filter((track) => track.mode !== "showing"),
  ];

  for (const track of sorted) {
    const active = [...(track.activeCues ?? [])] as VTTCue[];
    const text = captionLine(active.map((cue) => stripCueMarkup(cue.text)));
    if (text) {
      return {
        text,
        start: Math.min(...active.map((cue) => cue.startTime)),
        end: Math.max(...active.map((cue) => cue.endTime)),
      };
    }
  }

  const now = video.currentTime;
  for (const track of sorted) {
    const cues = [...(track.cues ?? [])] as VTTCue[];
    const recent = [...cues]
      .reverse()
      .find((cue) => cue.endTime <= now && now - cue.endTime <= RECENT_CUE_SLACK_S);
    if (recent) {
      const text = captionLine([stripCueMarkup(recent.text)]);
      if (text) return { text, start: recent.startTime, end: recent.endTime };
    }
  }

  return null;
}

export default defineContentScript({
  matches: ["https://rutube.ru/*", "https://*.rutube.ru/*"],
  main() {
    mountVideoTracker({
      findVideo: findActiveRutubeVideo,
      readCaption: readRutubeCaption,
      requestMeta: (videoId, onMeta) => {
        let cancelled = false;
        let timer = 0;

        const attempt = async (tries = 0) => {
          if (cancelled) return;
          const privateKey = new URLSearchParams(location.search).get("p") ?? undefined;
          const meta = await fetchRutubeMeta(videoId, privateKey);
          if (cancelled) return;
          if (meta) {
            onMeta(meta);
            return;
          }
          if (tries < META_TRIES) {
            timer = window.setTimeout(() => void attempt(tries + 1), META_RETRY_MS);
          }
        };
        void attempt();

        return () => {
          cancelled = true;
          window.clearTimeout(timer);
        };
      },
      subscribeNavigation: (onNavigate) => {
        let lastUrl = location.href;
        const check = () => {
          if (location.href === lastUrl) return;
          lastUrl = location.href;
          onNavigate();
        };

        const navigationApi = (window as unknown as { navigation?: EventTarget }).navigation;
        navigationApi?.addEventListener("currententrychange", check);
        window.addEventListener("popstate", check);
        window.addEventListener("hashchange", check);
        const titleObserver = new MutationObserver(check);
        if (document.head) titleObserver.observe(document.head, { childList: true, subtree: true, characterData: true });

        return () => {
          navigationApi?.removeEventListener("currententrychange", check);
          window.removeEventListener("popstate", check);
          window.removeEventListener("hashchange", check);
          titleObserver.disconnect();
        };
      },
    });
  },
});
