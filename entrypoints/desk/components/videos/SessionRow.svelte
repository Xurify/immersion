<script lang="ts">
  import { langColor } from "../../../../lib/colors.svelte";
  import { duration } from "../../../../lib/format";
  import type { Session } from "../../../../lib/types";
  import MixBar from "./MixBar.svelte";
  import { mixOf } from "./mix";

  let {
    session,
    onopen,
    onrename,
    ondelete,
  }: {
    session: Session;
    onopen: () => void;
    onrename: (name: string) => Promise<void>;
    ondelete: () => void;
  } = $props();

  let armed = $state(false);
  let expanded = $state(false);
  let renaming = $state(false);
  let draftName = $state("");
  let savingName = $state(false);
  let renameInput = $state<HTMLInputElement>();

  // The second click has to land soon after the first, so a stray click can't delete.
  $effect(() => {
    if (!armed) return;
    const timer = setTimeout(() => (armed = false), 3000);
    return () => clearTimeout(timer);
  });

  $effect(() => {
    if (renaming) renameInput?.focus();
  });

  const savedItems = $derived(session.tabs ?? session.videos);
  const totalCount = $derived(savedItems.length);
  const videoCount = $derived(session.videos.length);
  const otherCount = $derived(Math.max(0, totalCount - videoCount));
  const seconds = $derived(session.videos.reduce((sum, video) => sum + video.duration, 0));
  const parts = $derived(mixOf(session.videos.map((video) => ({ lang: video.lang, seconds: video.duration }))));
  const saved = $derived(new Date(session.savedAt).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" }));
  const videoById = $derived(new Map(session.videos.map((video) => [video.videoId, video])));

  const summaryText = $derived.by(() => {
    const items: string[] = [`Saved ${saved}`];
    if (otherCount > 0 && videoCount > 0) {
      items.push(`${totalCount} tabs (${videoCount} ${videoCount === 1 ? "video" : "videos"}, ${otherCount} other)`);
    } else if (otherCount > 0) {
      items.push(`${totalCount} ${totalCount === 1 ? "tab" : "tabs"}`);
    } else {
      items.push(`${videoCount} ${videoCount === 1 ? "video" : "videos"}`);
    }
    if (seconds > 0) items.push(duration(seconds));
    return items.join(" · ");
  });

  function startRename() {
    draftName = session.name;
    renaming = true;
  }

  function cancelRename() {
    renaming = false;
    draftName = "";
  }

  async function submitRename(event: SubmitEvent) {
    event.preventDefault();
    const trimmed = draftName.trim();
    if (!trimmed) return;
    savingName = true;
    await onrename(trimmed);
    savingName = false;
    renaming = false;
  }

  function onRenameKeydown(event: KeyboardEvent) {
    if (event.key === "Escape") cancelRename();
  }

  function remove() {
    if (!armed) {
      armed = true;
      return;
    }
    armed = false;
    ondelete();
  }

  function openSingleTab(url: string) {
    void browser.tabs.create({ url });
  }

  function hostOf(url: string): string {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  }
</script>

<li class="row">
  <div class="top">
    <div class="main">
      {#if renaming}
        <form class="rename-form" onsubmit={submitRename}>
          <input
            bind:this={renameInput}
            bind:value={draftName}
            class="input rename-input"
            aria-label="Session name"
            onkeydown={onRenameKeydown}
          />
          <button class="btn small" type="submit" disabled={savingName || !draftName.trim()}>Save</button>
          <button class="btn small soft" type="button" onclick={cancelRename}>Cancel</button>
        </form>
      {:else}
        <p class="name">{session.name}</p>
      {/if}
      <p class="meta">{summaryText}</p>
      {#if videoCount > 0}
        <MixBar {parts} height={6} />
      {/if}
    </div>
    <div class="actions">
      <button
        class="btn small soft"
        type="button"
        aria-expanded={expanded}
        onclick={() => (expanded = !expanded)}
      >
        {expanded ? "Hide tabs" : `View ${totalCount}`}
      </button>
      {#if !renaming}
        <button class="btn small soft" type="button" onclick={startRename}>Rename</button>
      {/if}
      <button class="btn small" type="button" onclick={onopen}>Open all</button>
      <button class="btn small ghost" type="button" onclick={remove}>{armed ? "Delete?" : "Delete"}</button>
    </div>
  </div>

  {#if expanded}
    <ul class="tab-list">
      {#each savedItems as item, index (item.url + index)}
        {@const video = "videoId" in item && item.videoId ? videoById.get(item.videoId) : undefined}
        <li>
          <button type="button" class="tab-item" onclick={() => openSingleTab(item.url)} title={item.url}>
            {#if video}
              <i class="dot" style:background={langColor(video.lang)} aria-hidden="true"></i>
            {:else}
              <i class="web-dot" aria-hidden="true"></i>
            {/if}
            <span class="tab-title">{item.title || item.url}</span>
            <span class="tab-host">{video?.duration ? duration(video.duration) : hostOf(item.url)}</span>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</li>

<style>
  .row {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 14px 16px;
    border-top: 1px solid var(--line);
  }

  .row:first-child {
    border-top: 0;
  }

  .top {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 14px;
    align-items: center;
  }

  .main {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }

  .name {
    margin: 0;
    overflow: hidden;
    font-size: 15px;
    font-weight: 700;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .rename-form {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .rename-input {
    min-width: min(18rem, 100%);
    min-height: 2.1rem;
    padding: 0 12px;
    border-radius: 9px;
    background: var(--bg);
  }

  .meta {
    margin: 0;
    color: var(--dim);
    font-size: 13px;
    font-variant-numeric: tabular-nums;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .tab-list {
    display: flex;
    flex-direction: column;
    gap: 2px;
    max-height: 260px;
    overflow-y: auto;
    margin: 0;
    padding: 8px;
    list-style: none;
    border-radius: 10px;
    background: var(--bg);
    box-shadow: inset 0 0 0 1px var(--line);
  }

  .tab-item {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 6px 8px;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: var(--ink);
    font-size: 13px;
    text-align: left;
    transition: background-color 0.12s ease;
  }

  .tab-item:hover {
    background: var(--soft);
  }

  .web-dot {
    display: inline-block;
    flex: none;
    width: 10px;
    height: 10px;
    border-radius: 3px;
    background: var(--line-2);
  }

  .tab-title {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tab-host {
    flex: none;
    color: var(--dim);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }

  @media (max-width: 680px) {
    .top {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
