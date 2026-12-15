/** One playback report from a tab. */
export interface Beat {
  videoId: string;
  playing: boolean;
  muted?: boolean;
  /** The tab was visible or in picture-in-picture, so muted playback was still being watched. */
  watching?: boolean;
  at: number;
}

/** Longer gaps mean the tab was asleep or the page was gone, so no listening happened. */
const MAX_GAP_MS = 15_000;
/** A single tick never credits more than this, even after a long stall. */
const MAX_CREDIT_MS = 10_000;

/**
 * Seconds of listening between two reports from one tab. The interval counts only when the
 * earlier report was playing and either unmuted or on screen: play and pause are reported at once,
 * so that report marks where the interval started. Muted playback on screen counts as watching with
 * subtitles; muted playback in a background tab is autoplay nobody hears or sees.
 */
export function listenedSeconds(previous: Beat | undefined, current: Beat): number {
  if (!previous || previous.videoId !== current.videoId || !previous.playing) return 0;
  if (previous.muted && !previous.watching) return 0;
  const gap = current.at - previous.at;
  if (gap > MAX_GAP_MS) return 0;
  return Math.min(gap, MAX_CREDIT_MS) / 1000;
}
