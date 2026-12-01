<script lang="ts">
  import { duration } from "../../../../lib/format";
  import { englishName, isCjk } from "../../../../lib/languages";
  import { langColor } from "../../../../lib/colors.svelte";
  import type { OpenVideo } from "../../../../lib/types";
  import LangName from "../../../../ui/LangName.svelte";
  import { selectionState } from "./selection";
  import VideoRow from "./VideoRow.svelte";

  let {
    lang,
    videos,
    seconds,
    loading,
    wide,
    longest,
    selected,
    ontoggle,
    onselectgroup,
    onfocus,
    onsetlang,
  }: {
    lang: string | null;
    videos: OpenVideo[];
    /** Seconds left across the videos whose length is known. */
    seconds: number;
    /** Videos whose length has not arrived yet. */
    loading: number;
    /** Spans the whole width; otherwise it sits in a side-by-side column. */
    wide: boolean;
    longest: number;
    selected: Set<number>;
    ontoggle: (video: OpenVideo, shiftKey: boolean) => void;
    onselectgroup: (select: boolean) => void;
    onfocus: (video: OpenVideo) => void;
    onsetlang: (video: OpenVideo, anchor: HTMLElement) => void;
  } = $props();

  const colour = $derived(langColor(lang));
  const groupLabel = $derived(lang ? englishName(lang) : "unknown-language");
  const groupSelection = $derived(selectionState(selected, videos));
  const summary = $derived(
    [`${videos.length} ${videos.length === 1 ? "video" : "videos"}`, seconds > 0 ? duration(seconds) : "", loading ? `${loading} loading` : ""]
      .filter(Boolean)
      .join(" · "),
  );
</script>

<section
  class="col"
  class:wide
  class:unknown={lang === null}
  style:--c={colour}
  aria-label={lang ? englishName(lang) : "Language not detected yet"}
>
  <header class="head">
    {#if lang}
      <span class="name" class:cjk={isCjk(lang)}><LangName {lang} /></span>
    {:else}
      <span class="unknown-name">Language not detected yet</span>
    {/if}

    <div class="head-actions">
      <span class="count">{summary}</span>

      {#if groupSelection.state === "some"}
        <button
          type="button"
          class="select-btn"
          onclick={() => onselectgroup(false)}
          aria-label="Clear {groupLabel} selection"
          title="Clear {groupSelection.count} selected in {groupLabel}"
        >
          <span>Clear ({groupSelection.count})</span>
        </button>
      {/if}

      <button
        type="button"
        class="select-btn"
        class:active={groupSelection.state === "all"}
        aria-pressed={groupSelection.state === "all"}
        aria-label={groupSelection.state === "all" ? `Deselect all ${groupLabel} videos` : `Select all ${groupLabel} videos`}
        title={groupSelection.state === "all" ? `Deselect all ${groupLabel} videos` : `Select all ${videos.length} ${groupLabel} videos`}
        onclick={() => onselectgroup(groupSelection.state !== "all")}
      >
        <svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
          {#if groupSelection.state === "all"}
            <rect x="1.5" y="1.5" width="11" height="11" rx="2.5" fill="currentColor" opacity="0.18" />
            <rect x="1.5" y="1.5" width="11" height="11" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.4" />
            <path d="M4 7.2 6.1 9.3 10.1 4.9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
          {:else}
            <rect x="1.5" y="1.5" width="11" height="11" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.4" />
          {/if}
        </svg>
        <span>{groupSelection.state === "all" ? "All selected" : "Select all"}</span>
      </button>
    </div>
  </header>

  <ul class="list">
    {#each videos as video (video.tabId)}
      <VideoRow
        {video}
        selected={selected.has(video.tabId)}
        {longest}
        ontoggle={(shiftKey) => ontoggle(video, shiftKey)}
        onfocus={() => onfocus(video)}
        onsetlang={(anchor) => onsetlang(video, anchor)}
      />
    {/each}
  </ul>
</section>

<style>
  .col {
    display: flex;
    flex-direction: column;
    min-width: 0;
    overflow: hidden;
    border-radius: 14px;
    background: var(--raised-2);
    box-shadow: var(--lift);
  }

  .col.wide {
    grid-column: 1 / -1;
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 12px;
    padding: 12px 16px;
    background: var(--c);
    color: #fff;
  }

  .unknown .head {
    background: var(--raised);
    color: var(--ink);
    box-shadow: inset 0 -1px 0 var(--line);
  }

  .name {
    font-size: 24px;
    line-height: 1.05;
  }

  .name.cjk {
    font-size: 22px;
  }

  .unknown-name {
    font-size: 16px;
    font-weight: 700;
  }

  .head-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .count {
    padding: 4px 10px;
    border-radius: var(--pill);
    background: rgb(0 0 0 / 0.18);
    font-size: 12px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  .unknown .count {
    background: var(--soft);
    color: var(--ink-2);
  }

  .select-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-height: 26px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--pill);
    background: rgb(255 255 255 / 0.18);
    color: #fff;
    font-size: 12px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    transition: background-color 0.14s ease, color 0.14s ease;
  }

  .select-btn:hover {
    background: rgb(255 255 255 / 0.28);
  }

  .select-btn:focus-visible {
    outline-color: #fff;
  }

  .select-btn.active {
    background: #fff;
    color: var(--c);
  }

  .select-btn.active:hover {
    background: rgb(255 255 255 / 0.9);
  }

  .unknown .select-btn {
    background: var(--soft);
    color: var(--ink);
    box-shadow: inset 0 0 0 1px var(--line);
  }

  .unknown .select-btn:hover {
    background: var(--line);
  }

  .unknown .select-btn:focus-visible {
    outline-color: var(--focus);
  }

  .unknown .select-btn.active {
    background: var(--ink);
    color: var(--on-ink);
    box-shadow: none;
  }

  .list {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 310px), 1fr));
    gap: 10px;
    margin: 0;
    padding: 12px;
    list-style: none;
  }
</style>
