import { eld } from "eld/extrasmall";
import type { Lang, VideoMeta } from "../types";

/** Titles this long are guessed from alone; shorter ones get the description's opening too. */
const TITLE_ALONE_MIN = 20;
const DESCRIPTION_CHARS = 300;
/** Fewer letters than this is too little text to guess from. */
const MIN_LETTERS = 12;

/**
 * Only a reliable top guess that is one of the goal languages is accepted. Other
 * guesses are too unreliable on titles (Norwegian and Danish swap), so those stay unknown.
 */
function guess(text: string, goals: Lang[]): Lang | null {
  if ((text.match(/\p{L}/gu) ?? []).length < MIN_LETTERS) return null;
  const result = eld.detect(text);
  if (!result.isReliable()) return null;
  const language = result.language;
  return goals.find((lang) => lang === language) ?? null;
}

/**
 * Guesses a video's goal language from its text, or null. The other languages stay
 * candidates so they can win the ranking and be rejected, rather than taking a goal's place.
 */
export function detectTextLang(title: string, description: string | undefined, goals: Lang[]): Lang | null {
  if (title.length >= TITLE_ALONE_MIN) {
    const fromTitle = guess(title, goals);
    if (fromTitle) return fromTitle;
  }
  return guess(`${title} ${description?.slice(0, DESCRIPTION_CHARS) ?? ""}`, goals);
}

/** Fills in a language from the text when YouTube's data gave none. */
export function withTextLang(meta: VideoMeta, description: string | undefined, goals: Lang[]): VideoMeta {
  if (meta.detectedLang) return meta;
  const detectedLang = detectTextLang(meta.title, description, goals);
  return detectedLang ? { ...meta, detectedLang, langSource: "text" } : meta;
}

/**
 * Guesses language from title/description on Rutube, allowing a Russian top match
 * when `eld` scores Russian and Bulgarian/Serbian closely on short Cyrillic titles.
 */
export function withRutubeTextLang(meta: VideoMeta, description: string | undefined, goals: Lang[]): VideoMeta {
  const strict = withTextLang(meta, description, goals);
  if (strict.detectedLang || !goals.includes("ru")) return strict;
  const sample = `${meta.title} ${description?.slice(0, DESCRIPTION_CHARS) ?? ""}`.trim();
  if ((sample.match(/\p{L}/gu) ?? []).length < MIN_LETTERS) return strict;
  if (eld.detect(sample).language === "ru") {
    return { ...meta, detectedLang: "ru", langSource: "text" };
  }
  return strict;
}
