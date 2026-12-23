<script lang="ts">
  import { awaitingLength } from "../../../lib/board";
  import { langColor } from "../../../lib/colors.svelte";
  import { data } from "../../../lib/data.svelte";
  import { hoursClock, uid } from "../../../lib/format";
  import { englishName } from "../../../lib/languages";
  import { send } from "../../../lib/messages";
  import { load, save } from "../../../lib/storage";
  import { defaultSessionName, type SaveableTabSummary } from "../../../lib/engine/savedSessions";
  import type { OpenVideo, ReadingItem, Session } from "../../../lib/types";
  import LangName from "../../../ui/LangName.svelte";
  import SetLanguagePopover from "../components/SetLanguagePopover.svelte";
  import LanguageColumn from "../components/videos/LanguageColumn.svelte";
  import MixBar from "../components/videos/MixBar.svelte";
  import { mixOf } from "../components/videos/mix";
  import ReadingRow from "../components/videos/ReadingRow.svelte";
  import SelectControl from "../components/videos/SelectControl.svelte";
  import {
    groupVideosByLanguage,
    selectionState,
    setGroupSelection,
    toggleRangeSelection,
    toggleVideoSelection,
  } from "../components/videos/selection";
  import SelectionBar from "../components/videos/SelectionBar.svelte";
  import SessionRow from "../components/videos/SessionRow.svelte";
  import SortControl from "../components/videos/SortControl.svelte";
  import VideoRow from "../components/videos/VideoRow.svelte";
  import {
    defaultDirectionFor,
    loadVideoGrouped,
    loadVideoSort,
    saveVideoGrouped,
    saveVideoSort,
    sortVideos,
    type SortDirection,
    type VideoSortKey,
  } from "../components/videos/sort";

  type Source = "open" | "saved" | "reading";
  interface LangTarget {
    videoId: string;
    channel: string;
    title: string;
    anchor: HTMLElement;
  }

  const UNKNOWN_LANG_KEY = "unknown";
  const langKey = (lang: string | null): string => lang ?? UNKNOWN_LANG_KEY;

  const initialSort = loadVideoSort();
  let source = $state<Source>("open");
  let query = $state("");
  let langFilter = $state<string | null>(null);
  let shortsOnly = $state(false);
  let sortKey = $state<VideoSortKey>(initialSort.key);
  let sortDir = $state<SortDirection>(initialSort.direction);
  let grouped = $state(loadVideoGrouped());
  let searchEl = $state<HTMLInputElement>();
  let selected = $state(new Set<number>());
  let lastSelectedTabId = $state<number | null>(null);
  let reading = $state<ReadingItem[] | null>(null);
  let problem = $state("");
  let langTarget = $state<LangTarget | null>(null);
  let saveAllOpen = $state(false);
  let saveAllName = $state("");
  let saveAllClose = $state(true);
  let saveAllBusy = $state(false);
  let saveAllInput = $state<HTMLInputElement>();
  let saveableSummary = $state<SaveableTabSummary>({ total: 0, videos: 0, other: 0 });

  const tabs = $derived(data.tabs);
  const goalLangs = $derived(Object.keys(data.goals));
  const needle = $derived(query.trim().toLowerCase());
  const matches = (...fields: string[]) => !needle || fields.some((field) => field.toLowerCase().includes(needle));

  const allLangGroups = $derived(groupVideosByLanguage(tabs, goalLangs));
  const activeLangFilter = $derived(
    langFilter !== null && allLangGroups.some((group) => langKey(group.lang) === langFilter) ? langFilter : null,
  );

  const totalShortsCount = $derived(tabs.filter((video) => video.isShort).length);
  const baseTabs = $derived(shortsOnly ? tabs.filter((video) => video.isShort) : tabs);
  const queryMatched = $derived(baseTabs.filter((video) => matches(video.title, video.channel)));
  const shortsCount = $derived(
    tabs.filter(
      (video) =>
        video.isShort &&
        (activeLangFilter === null || langKey(video.lang) === activeLangFilter) &&
        matches(video.title, video.channel),
    ).length,
  );
  const queryLangGroups = $derived(groupVideosByLanguage(queryMatched, goalLangs));
  const visible = $derived(
    activeLangFilter === null
      ? queryMatched
      : queryMatched.filter((video) => langKey(video.lang) === activeLangFilter),
  );
  const sortedVisible = $derived(sortVideos(visible, sortKey, sortDir));
  const loadingCount = $derived(tabs.filter(awaitingLength).length);
  const knownCount = $derived(tabs.length - loadingCount);
  const totalSeconds = $derived(tabs.reduce((sum, video) => sum + (video.duration > 0 ? video.remaining : 0), 0));
  const longest = $derived((shortsOnly ? baseTabs : tabs).reduce((max, video) => Math.max(max, video.duration), 1));
  const mix = $derived(mixOf(tabs.map((video) => ({ lang: video.lang, seconds: video.remaining }))));

  const groups = $derived(groupVideosByLanguage(sortedVisible, goalLangs));
  // Two or more groups flow in a 2-column bento grid; large groups (>6) or odd-last span full width.
  const useGrid = $derived(groups.length >= 2);

  const screen = $derived(grouped ? groups.flatMap((group) => group.videos) : sortedVisible);
  // Selection survives a search or language filter: hidden picks still count, in on-screen order.
  const picked = $derived.by(() => {
    const rank = new Map(screen.map((video, index): [number, number] => [video.tabId, index]));
    return tabs
      .filter((video) => selected.has(video.tabId))
      .sort((a, b) => (rank.get(a.tabId) ?? 1e9) - (rank.get(b.tabId) ?? 1e9));
  });
  const pickedSeconds = $derived(picked.reduce((sum, video) => sum + video.remaining, 0));

  const activeFilterLabel = $derived(
    activeLangFilter === null
      ? ""
      : activeLangFilter === UNKNOWN_LANG_KEY
        ? "unknown language"
        : englishName(activeLangFilter),
  );

  const savedSessions = $derived(
    [...data.sessions]
      .sort((a, b) => b.savedAt - a.savedAt)
      .filter((session) =>
        matches(
          session.name,
          ...session.videos.map((video) => video.title),
          ...(session.tabs ?? []).map((tab) => tab.title),
          ...(session.tabs ?? []).map((tab) => tab.url),
        ),
      ),
  );
  const readingList = $derived((reading ?? []).filter((item) => matches(item.title)));

  async function refreshSaveableSummary() {
    try {
      saveableSummary = await send("tabs:saveable-summary", {});
    } catch {
      // Background not ready yet.
    }
  }

  $effect(() => {
    void data.tabs;
    if (data.loaded) void refreshSaveableSummary();
  });

  $effect(() => {
    if (saveAllOpen) saveAllInput?.focus();
  });

  async function call(action: Promise<unknown>): Promise<boolean> {
    problem = "";
    try {
      await action;
      return true;
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error);
      return false;
    }
  }

  function setSource(next: Source) {
    source = next;
    if (next === "reading" && reading === null) {
      void call(send("reading:list", {}).then((items) => (reading = items)));
    }
  }

  function setSortKey(next: VideoSortKey) {
    sortKey = next;
    sortDir = defaultDirectionFor(next);
    saveVideoSort(sortKey, sortDir);
  }

  function toggleSortDirection() {
    sortDir = sortDir === "asc" ? "desc" : "asc";
    saveVideoSort(sortKey, sortDir);
  }

  function toggleGrouped() {
    grouped = !grouped;
    saveVideoGrouped(grouped);
  }

  function toggle(video: OpenVideo, shiftKey = false) {
    selected = shiftKey
      ? toggleRangeSelection(selected, screen, lastSelectedTabId, video.tabId)
      : toggleVideoSelection(selected, video.tabId);
    lastSelectedTabId = video.tabId;
  }

  function selectVideos(videos: readonly OpenVideo[], select: boolean) {
    selected = setGroupSelection(selected, videos, select);
    lastSelectedTabId = null;
  }

  function clearSelection() {
    selected = new Set();
    lastSelectedTabId = null;
  }

  function focus(video: OpenVideo) {
    void call(send("tabs:focus", { tabId: video.tabId }));
  }

  function setLanguage(video: OpenVideo, anchor: HTMLElement) {
    langTarget = langTarget?.anchor === anchor ? null : { videoId: video.videoId, channel: video.channel, title: video.title, anchor };
  }

  function startPicked() {
    void call(send("session:start", { tabIds: picked.map((video) => video.tabId) }));
  }

  async function closePicked() {
    const ok = await call(send("tabs:close", { tabIds: picked.map((video) => video.tabId) }));
    if (ok) clearSelection();
  }

  async function saveSession(name: string, closeTabs: boolean) {
    const session: Session = {
      id: uid(),
      name: name || defaultSessionName(),
      savedAt: Date.now(),
      videos: picked.map((video) => ({
        url: video.url,
        videoId: video.videoId,
        title: video.title,
        channel: video.channel,
        duration: video.duration,
        lang: video.lang,
      })),
    };
    const ok = await call(load("sessions").then((sessions) => save("sessions", [session, ...sessions])));
    if (ok) {
      if (closeTabs) await call(send("tabs:close", { tabIds: picked.map((video) => video.tabId) }));
      clearSelection();
    }
  }

  function openSaveAll() {
    void refreshSaveableSummary();
    saveAllName = "";
    saveAllClose = true;
    saveAllOpen = true;
  }

  function cancelSaveAll() {
    saveAllOpen = false;
    saveAllName = "";
  }

  async function submitSaveAll(event: SubmitEvent) {
    event.preventDefault();
    saveAllBusy = true;
    const ok = await call(send("session:save-all", { name: saveAllName.trim(), closeTabs: saveAllClose }));
    saveAllBusy = false;
    if (ok) {
      cancelSaveAll();
      clearSelection();
      source = "saved";
      void refreshSaveableSummary();
    }
  }

  function openSession(session: Session) {
    void call(send("session:open", { sessionId: session.id }));
  }

  async function renameSession(session: Session, name: string) {
    await call(
      load("sessions").then((sessions) =>
        save(
          "sessions",
          sessions.map((entry) => (entry.id === session.id ? { ...entry, name } : entry)),
        ),
      ),
    );
  }

  async function deleteSession(session: Session) {
    await call(load("sessions").then((sessions) => save("sessions", sessions.filter((entry) => entry.id !== session.id))));
  }

  function openReading(item: ReadingItem) {
    void browser.tabs.create({ url: item.url });
  }

  async function removeReading(item: ReadingItem) {
    const ok = await call(send("reading:remove", { url: item.url }));
    if (ok) reading = (reading ?? []).filter((entry) => entry.url !== item.url);
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable], dialog")) return;
    if (event.key === "/") {
      event.preventDefault();
      searchEl?.focus();
    } else if (event.key === "Escape" && picked.length) {
      clearSelection();
    }
  }
</script>

<svelte:window {onkeydown} />

<section class="videos" aria-busy={!data.loaded}>
  {#if data.loaded}
    <h1 class="sr-only">All videos</h1>

    <header class="hero-card">
      <div class="top">
        {#if tabs.length}
          <div class="total">
            {#if knownCount > 0}
              <p class="big">{hoursClock(totalSeconds)}<span class="unit">h</span></p>
            {:else}
              <p class="reading-now">Reading video details…</p>
            {/if}
            <p class="dim">
              left in {tabs.length} open {tabs.length === 1 ? "tab" : "tabs"}{knownCount > 0 && loadingCount ? ` · ${loadingCount} still loading` : ""}
            </p>
          </div>
        {/if}

        <div class="tools">
          <div class="seg" role="group" aria-label="Show">
            <button type="button" aria-current={source === "open" ? "true" : undefined} onclick={() => setSource("open")}>
              Open tabs <span class="count">{tabs.length}</span>
            </button>
            <button type="button" aria-current={source === "saved" ? "true" : undefined} onclick={() => setSource("saved")}>
              Saved sessions <span class="count">{data.sessions.length}</span>
            </button>
            <button type="button" aria-current={source === "reading" ? "true" : undefined} onclick={() => setSource("reading")}>
              Reading list
              {#if reading}<span class="count">{reading.length}</span>{/if}
            </button>
          </div>
          {#if source === "open" && tabs.length}
            <SortControl {sortKey} {sortDir} onkey={setSortKey} ondirection={toggleSortDirection} />
            <SelectControl
              {selected}
              visibleVideos={sortedVisible}
              languageGroups={queryLangGroups}
              {goalLangs}
              selectedCount={picked.length}
              onselectvideos={selectVideos}
              onclear={clearSelection}
            />
            <button
              type="button"
              class="group-toggle"
              aria-pressed={grouped}
              onclick={toggleGrouped}
              title={grouped ? "Show all videos in one list" : "Group videos by language"}
            >
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <path
                  d="M2.5 4h5M5 2.5V4M3.5 4c0 2.3 1.4 4 3 4.8M6.5 4c-.5 1.7-1.5 3.2-3.2 4.3M9 13l2.2-5.5L13.5 13M9.8 11.2h2.9"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.4"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
              <span>By language</span>
            </button>
          {/if}
          {#if (source === "open" || source === "saved") && saveableSummary.total > 0}
            <button
              type="button"
              class="btn small soft"
              onclick={() => (saveAllOpen ? cancelSaveAll() : openSaveAll())}
              aria-expanded={saveAllOpen}
            >
              Save all tabs ({saveableSummary.total})
            </button>
          {/if}
          <div class="search-wrap">
            <svg class="search-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.6" />
              <path d="M10.4 10.4 14 14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
            </svg>
            <input
              bind:this={searchEl}
              bind:value={query}
              type="search"
              class="input search"
              placeholder="Search videos"
              aria-label="Search videos"
              title="Press / to search"
            />
            {#if !query}
              <kbd class="search-kbd" aria-hidden="true">/</kbd>
            {/if}
          </div>
        </div>
      </div>

      {#if source === "open" && tabs.length}
        <MixBar parts={mix} height={10} />

        {#if allLangGroups.length >= 2 || totalShortsCount > 0 || shortsOnly}
          <div class="lang-filter" role="group" aria-label="Filter videos">
            {#if allLangGroups.length >= 2}
              <button
                type="button"
                class="pill"
                aria-pressed={activeLangFilter === null}
                onclick={() => (langFilter = null)}
              >
                <span>All</span>
                <span class="count">{queryMatched.length}</span>
              </button>
              {#each allLangGroups as group (group.lang ?? UNKNOWN_LANG_KEY)}
                {@const key = langKey(group.lang)}
                {@const matching = queryLangGroups.find((entry) => langKey(entry.lang) === key)}
                {@const matchCount = matching?.videos.length ?? 0}
                {@const groupSelected = matching ? selectionState(selected, matching.videos).count : 0}
                <button
                  type="button"
                  class="pill"
                  aria-pressed={activeLangFilter === key}
                  onclick={() => (langFilter = activeLangFilter === key ? null : key)}
                >
                  <i class="dot" style:background={langColor(group.lang)} aria-hidden="true"></i>
                  {#if group.lang}
                    <LangName lang={group.lang} />
                  {:else}
                    <span>Unknown</span>
                  {/if}
                  <span class="count">{groupSelected > 0 ? `${groupSelected}/${matchCount}` : matchCount}</span>
                </button>
              {/each}
            {/if}
            {#if totalShortsCount > 0 || shortsOnly}
              <button
                type="button"
                class="pill shorts-pill"
                class:push-end={allLangGroups.length >= 2}
                aria-pressed={shortsOnly}
                title="Show only YouTube and Rutube Shorts"
                onclick={() => (shortsOnly = !shortsOnly)}
              >
                <span>Shorts</span>
                <span class="count">{shortsCount}</span>
              </button>
            {/if}
          </div>
        {/if}
      {/if}
    </header>

    {#if problem}
      <p class="problem" role="alert">Could not do that. {problem}</p>
    {/if}

    {#if saveAllOpen}
      <form class="save-all-card surface" onsubmit={submitSaveAll}>
        <div class="save-all-head">
          <div>
            <p class="save-all-title">Save all current tabs</p>
            <p class="save-all-meta">
              {saveableSummary.total} {saveableSummary.total === 1 ? "tab" : "tabs"}
              {#if saveableSummary.videos > 0 && saveableSummary.other > 0}
                ({saveableSummary.videos} {saveableSummary.videos === 1 ? "video" : "videos"}, {saveableSummary.other} other)
              {:else if saveableSummary.videos > 0}
                ({saveableSummary.videos} {saveableSummary.videos === 1 ? "video" : "videos"})
              {/if}
            </p>
          </div>
          <label class="save-all-close">
            <input type="checkbox" bind:checked={saveAllClose} />
            <span>Close tabs after saving</span>
          </label>
        </div>
        <div class="save-all-controls">
          <input
            bind:this={saveAllInput}
            bind:value={saveAllName}
            class="input save-all-input"
            placeholder={defaultSessionName()}
            aria-label="Session name"
            onkeydown={(event) => {
              if (event.key === "Escape") cancelSaveAll();
            }}
          />
          <button class="btn small" type="submit" disabled={saveAllBusy || saveableSummary.total === 0}>
            {saveAllClose ? "Save & close tabs" : "Save session"}
          </button>
          <button class="btn small soft" type="button" onclick={cancelSaveAll}>Cancel</button>
        </div>
      </form>
    {/if}

    {#if source === "open"}
      {#if !tabs.length}
        <div class="empty-state">
          <h2>No videos open</h2>
          <p>Open a video on YouTube or Rutube in a language you are learning and it appears here, sorted by language.</p>
        </div>
      {:else if !visible.length}
        <p class="empty dim">
          {#if needle && activeLangFilter !== null}
            No open {shortsOnly ? "shorts" : "videos"} match “{query}” in {activeFilterLabel}.
          {:else if needle}
            No open {shortsOnly ? "shorts" : "videos"} match “{query}”.
          {:else if activeLangFilter !== null}
            No open {shortsOnly ? "shorts" : "videos"} in {activeFilterLabel}.
          {:else}
            No open shorts.
          {/if}
          {#if shortsOnly}
            <button type="button" class="reset-filter" onclick={() => (shortsOnly = false)}>Show all videos</button>
          {/if}
          {#if activeLangFilter !== null}
            <button type="button" class="reset-filter" onclick={() => (langFilter = null)}>Show all languages</button>
          {/if}
        </p>
      {:else if grouped}
        <div class:columns={useGrid} class:stack={!useGrid}>
          {#each groups as group, index (group.lang ?? UNKNOWN_LANG_KEY)}
            {@const isOddLast = useGrid && groups.length % 2 === 1 && index === groups.length - 1}
            <LanguageColumn
              lang={group.lang}
              videos={group.videos}
              seconds={group.seconds}
              loading={group.loading}
              wide={!useGrid || group.videos.length > 6 || isOddLast}
              {longest}
              {selected}
              ontoggle={toggle}
              onselectgroup={(select) => selectVideos(group.videos, select)}
              onfocus={focus}
              onsetlang={setLanguage}
            />
          {/each}
        </div>
      {:else}
        <ul class="flat-list">
          {#each sortedVisible as video (video.tabId)}
            <VideoRow
              {video}
              selected={selected.has(video.tabId)}
              {longest}
              ontoggle={(shiftKey) => toggle(video, shiftKey)}
              onfocus={() => focus(video)}
              onsetlang={(anchor) => setLanguage(video, anchor)}
            />
          {/each}
        </ul>
      {/if}
    {:else if source === "saved"}
      {#if !data.sessions.length}
        <div class="empty-state">
          <h2>No saved sessions yet</h2>
          <p>Save all your open tabs (YouTube or anything else) to close them now and reopen them at any time.</p>
          {#if saveableSummary.total > 0 && !saveAllOpen}
            <div class="empty-actions">
              <button type="button" class="btn small" onclick={openSaveAll}>
                Save all {saveableSummary.total} open {saveableSummary.total === 1 ? "tab" : "tabs"}
              </button>
            </div>
          {/if}
        </div>
      {:else if !savedSessions.length}
        <p class="empty dim">No saved sessions match “{query}”.</p>
      {:else}
        <ul class="rows">
          {#each savedSessions as session (session.id)}
            <SessionRow
              {session}
              onopen={() => openSession(session)}
              onrename={(name) => renameSession(session, name)}
              ondelete={() => deleteSession(session)}
            />
          {/each}
        </ul>
      {/if}
    {:else}
      {#if reading === null}
        <p class="empty dim">Loading your reading list.</p>
      {:else if !reading.length}
        <p class="empty dim">Nothing on your reading list yet.</p>
      {:else if !readingList.length}
        <p class="empty dim">No saved videos match “{query}”.</p>
      {:else}
        <ul class="rows">
          {#each readingList as item (item.url)}
            <ReadingRow {item} onopen={() => openReading(item)} onremove={() => removeReading(item)} />
          {/each}
        </ul>
      {/if}
    {/if}

    {#if langTarget}
      <SetLanguagePopover
        videoId={langTarget.videoId}
        channel={langTarget.channel}
        title={langTarget.title}
        anchor={langTarget.anchor}
        suggested={goalLangs}
        onclose={() => (langTarget = null)}
      />
    {/if}

    {#if source === "open" && picked.length}
      <SelectionBar
        count={picked.length}
        seconds={pickedSeconds}
        onsave={saveSession}
        onclear={clearSelection}
        onclose={closePicked}
        onstart={startPicked}
      />
    {/if}
  {/if}
</section>

<style>
  .videos {
    display: flex;
    flex-direction: column;
    gap: 20px;
    width: 100%;
    max-width: 1440px;
    margin: 0 auto;
    padding: 24px var(--gutter) 120px;
  }

  .hero-card {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 4px 0 0;
  }

  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 16px 24px;
  }

  .total {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 14px;
  }

  .total .big {
    margin: 0;
    font-size: clamp(46px, 5.5vw, 62px);
    line-height: 0.85;
  }

  .total .unit {
    font-size: 0.38em;
    color: var(--ink-2);
  }

  .reading-now {
    margin: 0;
    font-size: clamp(24px, 3vw, 34px);
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.05;
  }

  .total p.dim {
    margin: 0;
    font-size: 14.5px;
    font-weight: 500;
  }

  .tools {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }

  .group-toggle {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-height: 2.375rem;
    padding: 0 12px;
    border: 1.5px solid var(--line);
    border-radius: 10px;
    background: var(--raised);
    color: var(--dim);
    font-size: 13.5px;
    font-weight: 600;
    white-space: nowrap;
    transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
  }

  .group-toggle:hover {
    border-color: color-mix(in srgb, var(--ink) 28%, var(--line));
    color: var(--ink);
  }

  .group-toggle[aria-pressed="true"] {
    border-color: color-mix(in srgb, var(--ink) 28%, var(--line));
    background: var(--soft);
    color: var(--ink);
  }

  .search-wrap {
    position: relative;
    display: flex;
    align-items: center;
  }

  .search-icon {
    position: absolute;
    inset-inline-start: 13px;
    color: var(--dim);
    pointer-events: none;
  }

  .search {
    width: 230px;
    min-height: 2.375rem;
    max-width: 100%;
    padding-inline: 36px 32px;
    border-radius: 10px;
    background: var(--raised);
  }

  .search-kbd {
    position: absolute;
    inset-inline-end: 10px;
    display: inline-grid;
    place-items: center;
    min-width: 20px;
    height: 20px;
    padding-inline: 5px;
    border: 1px solid var(--line-2);
    border-radius: 5px;
    background: var(--raised);
    color: var(--dim);
    font-family: inherit;
    font-size: 11px;
    font-weight: 700;
    pointer-events: none;
  }

  .lang-filter {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .lang-filter .pill {
    min-height: 2rem;
    padding: 0 0.8rem;
    font-size: 13.5px;
    font-weight: 600;
  }

  .lang-filter .pill :global(.native) {
    font-size: 15px;
  }

  .shorts-pill.push-end {
    margin-inline-start: auto;
  }

  .reset-filter {
    margin-left: 8px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink);
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .columns {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
    gap: 14px;
  }

  @media (max-width: 820px) {
    .columns {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .stack {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .flat-list {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 310px), 1fr));
    gap: 10px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .rows {
    margin: 0;
    padding: 0;
    overflow: hidden;
    list-style: none;
    border-radius: var(--r-md);
    background: var(--raised);
    box-shadow: 0 0 0 1px var(--line);
  }

  .empty {
    margin: 0;
    padding: 28px 0;
    font-size: 16px;
  }

  .problem {
    margin: 0;
    color: var(--danger);
    font-size: 14px;
  }

  .save-all-card {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px;
    border-radius: var(--r-md);
  }

  .save-all-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px 16px;
  }

  .save-all-title {
    margin: 0;
    font-size: 15px;
    font-weight: 700;
  }

  .save-all-meta {
    margin: 2px 0 0;
    color: var(--dim);
    font-size: 13px;
    font-variant-numeric: tabular-nums;
  }

  .save-all-close {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 13.5px;
    font-weight: 600;
    cursor: pointer;
  }

  .save-all-close input {
    accent-color: var(--ink);
    cursor: pointer;
  }

  .save-all-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .save-all-input {
    flex: 1;
    min-width: min(18rem, 100%);
    min-height: 2.25rem;
    border-radius: 10px;
    background: var(--bg);
  }

  .empty-actions {
    margin-top: 16px;
  }

  @media (max-width: 520px) {
    .search-wrap,
    .search {
      width: 100%;
    }
  }
</style>
