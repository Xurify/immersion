import { videoIdOf } from "../format";
import { send, type RequestKey, type Requests, type TabCommands } from "../messages";
import type { VideoMeta } from "../types";
import { LIVE_FLAG, isTypingTarget } from "./page";
import { cleanTitle } from "./title";
import { showToast } from "./toast";

const TICK_MS = 5_000;
const WAIT_FOR_PLAYER_MS = 250;
const WAIT_FOR_PLAYER_TRIES = 40;
/** With no caption line start seen, a saved sentence starts this far back. */
const CAPTION_LEAD_S = 3;
/** Captions often end a moment after the last word is spoken. */
const CLIP_PAD_S = 0.5;
/** A seek can land on a keyframe a little before its target. */
const CLIP_SEEK_SLACK_S = 2;
/** Shorts loop instead of ending: a jump from this close to the end back to this close to the start is one full watch. */
const LOOP_EDGE_S = 1.5;

export interface CapturedCaption {
  text: string;
  start?: number;
  end?: number;
}

export interface VideoTrackerAdapter {
  findVideo: () => HTMLVideoElement | null;
  readCaption: (video: HTMLVideoElement) => CapturedCaption | null;
  observeCaptions?: (onChange: () => void) => () => void;
  requestMeta: (videoId: string, onMeta: (meta: VideoMeta) => void) => () => void;
  subscribeNavigation: (onNavigate: () => void) => () => void;
}

export function mountVideoTracker(adapter: VideoTrackerAdapter): void {
  const live = window as unknown as Record<string, (() => void) | undefined>;
  live[LIVE_FLAG]?.();

  let alive = true;
  let video: HTMLVideoElement | null = null;
  const attached = new WeakSet<HTMLVideoElement>();
  let meta: VideoMeta | null = null;
  let reportedFor: string | null = null;
  let clip: { start: number; end: number } | null = null;
  let captionText = "";
  let captionStart: number | null = null;
  let endedFor: string | null = null;
  let lastTime = 0;
  let stopMetaRequest: (() => void) | null = null;

  const currentVideoId = () => videoIdOf(location.href);

  function guard(error: unknown) {
    if (String(error).includes("invalidated") || !browser.runtime?.id) stop();
  }

  function report<K extends RequestKey>(type: K, payload: Requests[K]["req"]) {
    if (alive) send(type, payload).catch(guard);
  }

  /** Reported once per video, whether it ended or looped. */
  function onEnded() {
    const videoId = currentVideoId();
    if (!videoId || endedFor === videoId) return;
    endedFor = videoId;
    report("yt:ended", { videoId });
  }

  function catchLoop() {
    if (!video) return;
    const now = video.currentTime;
    const length = video.duration;
    if (Number.isFinite(length) && length > LOOP_EDGE_S * 2 && lastTime >= length - LOOP_EDGE_S && now <= LOOP_EDGE_S) {
      onEnded();
    }
    lastTime = now;
  }

  function endClipIfDone() {
    if (clip && video && video.currentTime >= clip.end) {
      video.pause();
      clip = null;
    }
  }

  function dropClipIfSeekAway() {
    if (clip && video && (video.currentTime < clip.start - CLIP_SEEK_SLACK_S || video.currentTime > clip.end)) {
      clip = null;
    }
  }

  function attachVideo() {
    const found = adapter.findVideo();
    if (!found || found === video) return;
    video = found;
    if (attached.has(found)) return;
    attached.add(found);
    const active = () => alive && video === found;
    found.addEventListener("play", () => { if (active()) tick(); });
    found.addEventListener("pause", () => { if (active()) tick(); });
    found.addEventListener("ended", () => { if (active()) onEnded(); });
    found.addEventListener("timeupdate", () => {
      if (!active()) return;
      endClipIfDone();
      catchLoop();
    });
    found.addEventListener("seeked", () => { if (active()) dropClipIfSeekAway(); });
  }

  function tick() {
    attachVideo();
    const videoId = currentVideoId();
    if (!alive || !videoId || !video) return;
    const watching = document.visibilityState === "visible" || Boolean(document.pictureInPictureElement);
    report("yt:tick", {
      videoId,
      position: video.currentTime,
      playing: !video.paused && !video.ended,
      muted: video.muted,
      watching,
    });
  }

  function onNavigate() {
    if (!alive) return;
    meta = null;
    reportedFor = null;
    lastTime = 0;
    stopMetaRequest?.();
    stopMetaRequest = null;
    attachVideo();
    const videoId = currentVideoId();
    if (!videoId) return;
    stopMetaRequest = adapter.requestMeta(videoId, (incoming) => {
      if (!alive || incoming.videoId !== currentVideoId() || reportedFor === incoming.videoId) return;
      reportedFor = incoming.videoId;
      meta = incoming;
      report("yt:meta", incoming);
    });
  }

  function whenPlayerReady(run: (player: HTMLVideoElement) => void, tries = 0) {
    const player = adapter.findVideo();
    if (player && player.readyState >= HTMLMediaElement.HAVE_METADATA) {
      attachVideo();
      run(player);
      return;
    }
    if (alive && tries < WAIT_FOR_PLAYER_TRIES) {
      window.setTimeout(() => whenPlayerReady(run, tries + 1), WAIT_FOR_PLAYER_MS);
    }
  }

  function playClip(start: number, end: number) {
    clip = { start, end };
    whenPlayerReady((player) => {
      player.currentTime = start;
      player.play().catch(() => {});
    });
  }

  function onTabCommand(message: unknown) {
    const command = message as { type?: string; payload?: TabCommands["clip:play"] } | undefined;
    if (!alive) return false;
    if (command?.type === "video:play") {
      clip = null;
      whenPlayerReady((player) => {
        player.play().catch(() => {});
      });
    } else if (command?.type === "video:pause") {
      video?.pause();
    } else if (command?.type === "clip:play" && command.payload) {
      playClip(command.payload.start, command.payload.end);
    }
    return false;
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key.toLowerCase() !== "s" || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (isTypingTarget(event.target)) return;
    attachVideo();
    const videoId = currentVideoId();
    if (!videoId || !video || !alive) return;

    const captured = adapter.readCaption(video);
    if (!captured?.text) {
      showToast("Turn on captions to save a sentence");
      return;
    }
    const known = meta?.videoId === videoId ? meta : null;
    const now = video.currentTime;
    const start = captured.start ?? (captured.text === captionText && captionStart !== null ? captionStart : now - CAPTION_LEAD_S);
    const end = captured.end ?? now + CLIP_PAD_S;
    send("yt:save-sentence", {
      text: captured.text,
      translation: "",
      lang: known?.detectedLang ?? null,
      videoId,
      videoTitle: known?.title ?? cleanTitle(document.title),
      channel: known?.channel ?? "",
      start,
      end,
    }).then(
      (reply) => showToast(reply.saved ? "Saved to Review" : "Already saved"),
      (error: unknown) => {
        guard(error);
        showToast("Could not save");
      },
    );
  }

  const stopCaptionObserver = adapter.observeCaptions?.(() => {
    if (!video) return;
    const text = adapter.readCaption(video)?.text ?? "";
    if (text === captionText) return;
    captionText = text;
    captionStart = text && video ? video.currentTime : null;
  });

  const stopNavigation = adapter.subscribeNavigation(onNavigate);
  browser.runtime.onMessage.addListener(onTabCommand);
  window.addEventListener("keydown", onKeyDown, true);
  const timer = window.setInterval(tick, TICK_MS);

  function stop() {
    alive = false;
    clip = null;
    window.clearInterval(timer);
    stopMetaRequest?.();
    stopCaptionObserver?.();
    stopNavigation();
    browser.runtime.onMessage.removeListener(onTabCommand);
    window.removeEventListener("keydown", onKeyDown, true);
  }
  live[LIVE_FLAG] = stop;

  onNavigate();
}
