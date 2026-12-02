<script lang="ts">
  import { langColor } from "../../../../lib/colors.svelte";
  import { clock, duration, thumbnail } from "../../../../lib/format";
  import { englishName } from "../../../../lib/languages";
  import type { Session } from "../../../../lib/types";
  import MixBar from "./MixBar.svelte";
  import { mixOf } from "./mix";
  import {
    buildSessionEntries,
    defaultSessionSortDirection,
    loadSessionViewMode,
    saveSessionViewMode,
    SESSION_SORT_OPTIONS,
    sortSessionEntries,
    type SessionItemSortKey,
    type SessionViewMode,
  } from "./sessionSort";
  import type { SortDirection } from "./sort";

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
  let viewMode = $state<SessionViewMode>(loadSessionViewMode());
  let sortKey = $state<SessionItemSortKey>("order");
  let sortDir = $state<SortDirection>("asc");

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
  const entries = $derived(buildSessionEntries(savedItems, session.videos));
  const sortedEntries = $derived(sortSessionEntries(entries, sortKey, sortDir));
  const previewVideos = $derived(session.videos.slice(0, 4));
  const totalCount = $derived(savedItems.length);
  const videoCount = $derived(session.videos.length);
  const otherCount = $derived(Math.max(0, totalCount - videoCount));
  const seconds = $derived(session.videos.reduce((sum, video) => sum + video.duration, 0));
  const parts = $derived(mixOf(session.videos.map((video) => ({ lang: video.lang, seconds: video.duration }))));
  const saved = $derived.by(() => {
    const date = new Date(session.savedAt);
    const day = date.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
    const time = date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    return `${day} · ${time}`;
  });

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

  function setViewMode(next: SessionViewMode) {
    viewMode = next;
    saveSessionViewMode(next);
  }

  function onSortChange(event: Event) {
    const next = (event.currentTarget as HTMLSelectElement).value as SessionItemSortKey;
    sortKey = next;
    sortDir = defaultSessionSortDirection(next);
  }

  function toggleSortDirection() {
    sortDir = sortDir === "asc" ? "desc" : "asc";
  }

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
    {#if previewVideos.length > 0}
      <button
        type="button"
        class="preview-strip"
        onclick={() => (expanded = !expanded)}
        aria-label={expanded ? "Hide session tabs" : "Preview session tabs"}
        title={expanded ? "Hide tabs" : "View tabs"}
      >
        {#each previewVideos as video, index (video.videoId + index)}
          <span class="preview-thumb" style:z-index={previewVideos.length - index}>
            <img
              src={thumbnail(video.videoId)}
              alt=""
              loading="lazy"
              onerror={(event) => {
                (event.currentTarget as HTMLImageElement).style.visibility = "hidden";
              }}
            />
          </span>
        {/each}
      </button>
    {/if}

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
    <div class="drawer">
      <div class="drawer-bar">
        <span class="drawer-count">{sortedEntries.length} {sortedEntries.length === 1 ? "item" : "items"}</span>

        <div class="drawer-controls">
          <div class="sort-pair">
            <label class="sr-only" for="sort-{session.id}">Sort items</label>
            <select id="sort-{session.id}" class="sort-select" value={sortKey} onchange={onSortChange}>
              {#each SESSION_SORT_OPTIONS as option (option.id)}
                <option value={option.id}>{option.label}</option>
              {/each}
            </select>
            <button
              type="button"
              class="dir-btn"
              onclick={toggleSortDirection}
              aria-label={sortDir === "asc" ? "Sort ascending" : "Sort descending"}
              title={sortDir === "asc" ? "Ascending — click to reverse" : "Descending — click to reverse"}
            >
              {sortDir === "asc" ? "↑" : "↓"}
            </button>
          </div>

          <div class="view-seg" role="group" aria-label="View mode">
            <button
              type="button"
              aria-pressed={viewMode === "grid"}
              onclick={() => setViewMode("grid")}
              title="Grid view"
            >
              <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
                <rect x="2" y="2" width="5" height="5" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.4" />
                <rect x="9" y="2" width="5" height="5" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.4" />
                <rect x="2" y="9" width="5" height="5" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.4" />
                <rect x="9" y="9" width="5" height="5" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.4" />
              </svg>
              <span>Grid</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "list"}
              onclick={() => setViewMode("list")}
              title="List view"
            >
              <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
                <path d="M2.5 4h11M2.5 8h11M2.5 12h11" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
              </svg>
              <span>List</span>
            </button>
          </div>
        </div>
      </div>

      {#if viewMode === "grid"}
        <ul class="item-grid">
          {#each sortedEntries as entry (entry.url + entry.index)}
            {@const host = hostOf(entry.url)}
            <li class="grid-card">
              <button type="button" class="grid-open" onclick={() => openSingleTab(entry.url)} title={entry.url}>
                <span class="grid-thumb">
                  {#if entry.video}
                    <img
                      src={thumbnail(entry.video.videoId)}
                      alt=""
                      loading="lazy"
                      onerror={(event) => {
                        (event.currentTarget as HTMLImageElement).style.visibility = "hidden";
                      }}
                    />
                    {#if entry.video.duration > 0}
                      <span class="dur-badge">{clock(entry.video.duration)}</span>
                    {/if}
                  {:else}
                    <span class="site-placeholder">
                      <span class="site-glyph">{host.slice(0, 1).toUpperCase() || "W"}</span>
                      <span class="site-host">{host}</span>
                    </span>
                  {/if}
                </span>

                <span class="grid-body">
                  <span class="grid-title">{entry.title}</span>
                  <span class="grid-meta">
                    {#if entry.video?.lang}
                      <i class="dot" style:background={langColor(entry.video.lang)} aria-hidden="true"></i>
                      <span>{englishName(entry.video.lang)}</span>
                      {#if entry.video.channel}
                        <span aria-hidden="true">·</span>
                      {/if}
                    {/if}
                    <span class="sub-text">{entry.video?.channel || host}</span>
                  </span>
                </span>
              </button>
            </li>
          {/each}
        </ul>
      {:else}
        <ul class="item-list">
          {#each sortedEntries as entry (entry.url + entry.index)}
            {@const host = hostOf(entry.url)}
            <li>
              <button type="button" class="list-item" onclick={() => openSingleTab(entry.url)} title={entry.url}>
                <span class="list-thumb">
                  {#if entry.video}
                    <img
                      src={thumbnail(entry.video.videoId)}
                      alt=""
                      loading="lazy"
                      onerror={(event) => {
                        (event.currentTarget as HTMLImageElement).style.visibility = "hidden";
                      }}
                    />
                  {:else}
                    <span class="list-site-glyph">{host.slice(0, 1).toUpperCase() || "W"}</span>
                  {/if}
                </span>

                <span class="list-main">
                  <span class="list-title">{entry.title}</span>
                  <span class="list-sub">
                    {#if entry.video?.lang}
                      <i class="dot" style:background={langColor(entry.video.lang)} aria-hidden="true"></i>
                      <span>{englishName(entry.video.lang)}</span>
                      <span aria-hidden="true">·</span>
                    {/if}
                    <span>{entry.video?.channel || host}</span>
                  </span>
                </span>

                <span class="list-right">
                  {entry.video && entry.video.duration > 0 ? clock(entry.video.duration) : host}
                </span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  {/if}
</li>

<style>
  .row {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 16px 18px;
    border-top: 1px solid var(--line);
  }

  .row:first-child {
    border-top: 0;
  }

  .top {
    display: flex;
    flex-wrap: wrap;
    gap: 14px 16px;
    align-items: center;
  }

  .preview-strip {
    display: flex;
    align-items: center;
    padding: 0;
    border: 0;
    background: none;
  }

  .preview-thumb {
    position: relative;
    width: 56px;
    aspect-ratio: 16 / 9;
    overflow: hidden;
    border-radius: 6px;
    background: var(--soft);
    box-shadow: 0 0 0 2px var(--raised);
  }

  .preview-thumb + .preview-thumb {
    margin-inline-start: -18px;
  }

  .preview-thumb img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .main {
    flex: 1 1 240px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }

  .name {
    margin: 0;
    overflow: hidden;
    font-size: 16px;
    font-weight: 750;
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

  .drawer {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 14px;
    border-radius: 12px;
    background: var(--bg);
    box-shadow: inset 0 0 0 1px var(--line);
  }

  .drawer-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .drawer-count {
    color: var(--dim);
    font-size: 13px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .drawer-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .sort-pair {
    display: inline-flex;
    align-items: center;
    border-radius: 9px;
    background: var(--raised);
    box-shadow: inset 0 0 0 1px var(--line);
    overflow: hidden;
  }

  .sort-select {
    min-height: 2rem;
    padding: 0 10px;
    border: 0;
    background: transparent;
    color: var(--ink);
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
  }

  .sort-select:focus-visible {
    outline: none;
  }

  .dir-btn {
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    border: 0;
    border-inline-start: 1px solid var(--line);
    background: transparent;
    color: var(--ink-2);
    font-size: 13px;
    font-weight: 700;
  }

  .dir-btn:hover {
    background: var(--soft);
    color: var(--ink);
  }

  .view-seg {
    display: inline-flex;
    gap: 2px;
    padding: 3px;
    border-radius: 9px;
    background: var(--soft);
    box-shadow: inset 0 0 0 1px var(--line);
  }

  .view-seg button {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-height: 1.65rem;
    padding: 0 10px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--dim);
    font-size: 12.5px;
    font-weight: 600;
  }

  .view-seg button:hover {
    color: var(--ink);
  }

  .view-seg button[aria-pressed="true"] {
    background: var(--raised);
    color: var(--ink);
    box-shadow: 0 1px 2px var(--shadow);
  }

  .item-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr));
    gap: 10px;
    max-height: 540px;
    overflow-y: auto;
    margin: 0;
    padding: 2px;
    list-style: none;
  }

  .grid-card {
    min-width: 0;
  }

  .grid-open {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
    height: 100%;
    padding: 8px;
    border: 0;
    border-radius: 10px;
    background: var(--raised);
    box-shadow: var(--lift);
    color: inherit;
    text-align: start;
    transition: box-shadow 0.15s ease, transform 0.12s ease;
  }

  .grid-open:hover {
    box-shadow: 0 0 0 1px var(--line-2), 0 4px 12px -6px var(--shadow);
  }

  .grid-open:active {
    transform: scale(0.985);
  }

  .grid-thumb {
    position: relative;
    width: 100%;
    aspect-ratio: 16 / 9;
    overflow: hidden;
    border-radius: 7px;
    background: var(--soft);
  }

  .grid-thumb img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .dur-badge {
    position: absolute;
    right: 6px;
    bottom: 6px;
    padding: 2px 6px;
    border-radius: 5px;
    background: rgb(14 13 12 / 0.82);
    color: #fff;
    font-size: 11px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  .site-placeholder {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    width: 100%;
    height: 100%;
    color: var(--dim);
  }

  .site-glyph {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 9px;
    background: var(--raised);
    color: var(--ink);
    font-size: 15px;
    font-weight: 800;
  }

  .site-host {
    max-width: 90%;
    overflow: hidden;
    font-size: 11.5px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .grid-body {
    display: flex;
    flex-direction: column;
    gap: 5px;
    min-width: 0;
    padding: 0 2px 2px;
  }

  .grid-title {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    font-size: 13.5px;
    font-weight: 650;
    line-height: 1.3;
  }

  .grid-meta {
    display: flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
    color: var(--dim);
    font-size: 12px;
  }

  .sub-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .item-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-height: 540px;
    overflow-y: auto;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .list-item {
    display: grid;
    grid-template-columns: 88px minmax(0, 1fr) auto;
    gap: 12px;
    align-items: center;
    width: 100%;
    padding: 6px 8px;
    border: 0;
    border-radius: 9px;
    background: transparent;
    color: var(--ink);
    text-align: start;
    transition: background-color 0.12s ease;
  }

  .list-item:hover {
    background: var(--raised);
  }

  .list-thumb {
    display: grid;
    place-items: center;
    width: 88px;
    aspect-ratio: 16 / 9;
    overflow: hidden;
    border-radius: 6px;
    background: var(--soft);
  }

  .list-thumb img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .list-site-glyph {
    font-size: 14px;
    font-weight: 800;
    color: var(--dim);
  }

  .list-main {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }

  .list-title {
    overflow: hidden;
    font-size: 13.5px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .list-sub {
    display: flex;
    align-items: center;
    gap: 5px;
    overflow: hidden;
    color: var(--dim);
    font-size: 12px;
    white-space: nowrap;
  }

  .list-right {
    color: var(--dim);
    font-size: 12.5px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
</style>
