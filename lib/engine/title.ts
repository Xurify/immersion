/** Drops unread prefixes ("(3) ") and platform suffixes (" - YouTube", Rutube watch suffixes). */
export function cleanTitle(raw: string): string {
  return raw
    .replace(/^\(\d+\)\s*/, "")
    .replace(/\s*-\s*YouTube$/, "")
    .replace(/\s+[-—]\s+смотреть\s+(?:короткие\s+)?видео[\s\S]*$/i, "")
    .replace(/\s+[-—|]\s+RUTUBE$/i, "")
    .trim();
}
