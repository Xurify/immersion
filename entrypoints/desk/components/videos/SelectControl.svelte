<script lang="ts">
  import { tick } from "svelte";
  import { langColor } from "../../../../lib/colors.svelte";
  import { duration } from "../../../../lib/format";
  import { englishName } from "../../../../lib/languages";
  import type { OpenVideo } from "../../../../lib/types";
  import LangName from "../../../../ui/LangName.svelte";
  import { selectionState, type LanguageGroup, type SelectionState } from "./selection";

  let {
    selected,
    visibleVideos,
    languageGroups,
    goalLangs,
    selectedCount,
    onselectvideos,
    onclear,
  }: {
    selected: ReadonlySet<number>;
    visibleVideos: readonly OpenVideo[];
    languageGroups: readonly LanguageGroup[];
    goalLangs: readonly string[];
    selectedCount: number;
    onselectvideos: (videos: readonly OpenVideo[], select: boolean) => void;
    onclear: () => void;
  } = $props();

  let open = $state(false);
  let wrap = $state<HTMLDivElement>();
  let trigger = $state<HTMLButtonElement>();
  let menu = $state<HTMLDivElement>();

  const queryVideos = $derived(languageGroups.flatMap((group) => group.videos));
  const visibleInfo = $derived(selectionState(selected, visibleVideos));
  const nonGoalVideos = $derived(
    goalLangs.length > 0 ? queryVideos.filter((video) => video.lang === null || !goalLangs.includes(video.lang)) : [],
  );
  const nonGoalInfo = $derived(selectionState(selected, nonGoalVideos));

  const statusGroups = $derived.by(() => {
    const groups: { id: string; label: string; videos: OpenVideo[] }[] = [];
    const unwatched = visibleVideos.filter((video) => video.duration > 0 && video.position === 0);
    const started = visibleVideos.filter((video) => video.position > 0);
    const shorts = visibleVideos.filter((video) => video.isShort);
    const asleep = visibleVideos.filter((video) => video.asleep);

    if (unwatched.length > 0 && unwatched.length < visibleVideos.length) {
      groups.push({ id: "unwatched", label: "Unwatched", videos: unwatched });
    }
    if (started.length > 0 && started.length < visibleVideos.length) {
      groups.push({ id: "started", label: "Already started", videos: started });
    }
    if (shorts.length > 0) {
      groups.push({ id: "shorts", label: "Shorts", videos: shorts });
    }
    if (asleep.length > 0) {
      groups.push({ id: "asleep", label: "Asleep tabs", videos: asleep });
    }
    return groups;
  });

  function menuButtons(): HTMLButtonElement[] {
    if (!menu) return [];
    return [...menu.querySelectorAll<HTMLButtonElement>("[role='menuitem']:not(:disabled), [role='menuitemcheckbox']:not(:disabled)")];
  }

  async function openMenu(focusTarget: "first" | "last" = "first") {
    open = true;
    await tick();
    const buttons = menuButtons();
    if (!buttons.length) return;
    if (focusTarget === "last") buttons[buttons.length - 1]?.focus();
    else buttons[0]?.focus();
  }

  function toggleMenu() {
    if (open) open = false;
    else void openMenu("first");
  }

  function selectAllVisible() {
    onselectvideos(visibleVideos, true);
    open = false;
    trigger?.focus();
  }

  function clearAll() {
    onclear();
    open = false;
    trigger?.focus();
  }

  function toggleSubset(videos: readonly OpenVideo[], state: SelectionState) {
    onselectvideos(videos, state !== "all");
  }

  function onTriggerKeydown(event: KeyboardEvent) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      void openMenu("first");
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      void openMenu("last");
    }
  }

  function onMenuKeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      open = false;
      trigger?.focus();
      return;
    }
    if (event.key === "Tab") {
      open = false;
      return;
    }

    const buttons = menuButtons();
    if (!buttons.length) return;
    const currentIndex = buttons.indexOf(document.activeElement as HTMLButtonElement);

    if (event.key === "ArrowDown") {
      event.preventDefault();
      buttons[(currentIndex + 1) % buttons.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      buttons[(currentIndex - 1 + buttons.length) % buttons.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      buttons[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      buttons[buttons.length - 1]?.focus();
    }
  }

  $effect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && wrap?.contains(event.target)) return;
      open = false;
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  });
</script>

{#snippet checkGlyph(state: SelectionState)}
  <span class="box" class:some={state === "some"} class:all={state === "all"} aria-hidden="true">
    {#if state === "all"}
      <svg viewBox="0 0 12 12" width="10" height="10">
        <path d="M2 6.2 4.8 9 10 3.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    {:else if state === "some"}
      <svg viewBox="0 0 12 12" width="10" height="10">
        <path d="M3 6h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      </svg>
    {/if}
  </span>
{/snippet}

<div class="select-wrap" class:open bind:this={wrap}>
  <button
    type="button"
    class="select-trigger"
    class:solo={selectedCount === 0}
    bind:this={trigger}
    aria-haspopup="menu"
    aria-expanded={open}
    aria-label={selectedCount > 0 ? `Select videos (${selectedCount} selected)` : "Select videos by language or status"}
    onclick={toggleMenu}
    onkeydown={onTriggerKeydown}
  >
    <svg class="select-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <rect x="2.2" y="2.2" width="11.6" height="11.6" rx="2.8" fill="none" stroke="currentColor" stroke-width="1.5" />
      <path d="M5 8.2 7 10.2 11 5.8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
    <span>Select</span>
    {#if selectedCount > 0}
      <span class="badge">{selectedCount}</span>
    {/if}
    <svg class="chevron" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
      <path d="M3 4.5 6 7.5l3-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  </button>

  {#if selectedCount > 0}
    <button
      type="button"
      class="clear-trigger"
      onclick={onclear}
      aria-label="Clear selection ({selectedCount})"
      title="Clear selection (Esc)"
    >
      <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
        <path d="M3 3l6 6M9 3 3 9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
      </svg>
      <span>Clear</span>
    </button>
  {/if}

  {#if open}
    <div
      class="select-menu"
      role="menu"
      aria-label="Select videos"
      tabindex="-1"
      bind:this={menu}
      onkeydown={onMenuKeydown}
    >
      <div class="section">
        <button
          type="button"
          class="menu-item"
          role="menuitem"
          disabled={visibleVideos.length === 0 || visibleInfo.state === "all"}
          onclick={selectAllVisible}
        >
          <span>Select all visible</span>
          <span class="meta">{visibleVideos.length}</span>
        </button>

        {#if nonGoalVideos.length > 0}
          <button
            type="button"
            class="menu-item"
            class:active={nonGoalInfo.state !== "none"}
            role="menuitemcheckbox"
            aria-checked={nonGoalInfo.state === "all" ? "true" : nonGoalInfo.state === "some" ? "mixed" : "false"}
            onclick={() => toggleSubset(nonGoalVideos, nonGoalInfo.state)}
          >
            <span class="item-main">
              {@render checkGlyph(nonGoalInfo.state)}
              <span>Non-goal languages</span>
            </span>
            <span class="meta">
              {nonGoalInfo.state === "some" ? `${nonGoalInfo.count}/${nonGoalInfo.total}` : nonGoalInfo.total}
            </span>
          </button>
        {/if}

        {#if selectedCount > 0}
          <button type="button" class="menu-item" role="menuitem" onclick={clearAll}>
            <span>Deselect all</span>
            <span class="meta">{selectedCount}</span>
          </button>
        {/if}
      </div>

      {#if languageGroups.length}
        <div class="divider" role="separator"></div>
        <div class="section">
          <p class="heading" aria-hidden="true">By language</p>
          {#each languageGroups as group (group.lang ?? "unknown")}
            {@const info = selectionState(selected, group.videos)}
            <button
              type="button"
              class="menu-item"
              class:active={info.state !== "none"}
              role="menuitemcheckbox"
              aria-checked={info.state === "all" ? "true" : info.state === "some" ? "mixed" : "false"}
              aria-label="{group.lang ? englishName(group.lang) : 'Unknown language'}, {info.count} of {info.total} selected"
              onclick={() => toggleSubset(group.videos, info.state)}
            >
              <span class="item-main">
                {@render checkGlyph(info.state)}
                <i class="dot" style:background={langColor(group.lang)} aria-hidden="true"></i>
                <span class="lang-text">
                  {#if group.lang}
                    <LangName lang={group.lang} />
                  {:else}
                    <span>Unknown</span>
                  {/if}
                </span>
              </span>
              <span class="meta">
                {info.state === "some" ? `${info.count}/${info.total}` : info.total}{#if group.seconds > 0} · {duration(group.seconds)}{/if}
              </span>
            </button>
          {/each}
        </div>
      {/if}

      {#if statusGroups.length}
        <div class="divider" role="separator"></div>
        <div class="section">
          <p class="heading" aria-hidden="true">By status</p>
          {#each statusGroups as status (status.id)}
            {@const info = selectionState(selected, status.videos)}
            <button
              type="button"
              class="menu-item"
              class:active={info.state !== "none"}
              role="menuitemcheckbox"
              aria-checked={info.state === "all" ? "true" : info.state === "some" ? "mixed" : "false"}
              onclick={() => toggleSubset(status.videos, info.state)}
            >
              <span class="item-main">
                {@render checkGlyph(info.state)}
                <span>{status.label}</span>
              </span>
              <span class="meta">
                {info.state === "some" ? `${info.count}/${info.total}` : info.total}
              </span>
            </button>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .select-wrap {
    position: relative;
    display: inline-flex;
    align-items: stretch;
    min-height: 2.375rem;
    border: 1.5px solid var(--line);
    border-radius: 10px;
    background: var(--raised);
    transition: border-color 0.15s ease;
  }

  .select-wrap:hover,
  .select-wrap.open {
    border-color: color-mix(in srgb, var(--ink) 28%, var(--line));
  }

  .select-trigger,
  .clear-trigger {
    display: inline-flex;
    align-items: center;
    min-height: calc(2.375rem - 3px);
    border: 0;
    background: transparent;
    font-size: 13.5px;
    font-weight: 600;
    white-space: nowrap;
    transition: background-color 0.15s ease, color 0.15s ease;
  }

  .select-trigger {
    gap: 7px;
    padding: 0 10px 0 11px;
    border-start-start-radius: 8.5px;
    border-end-start-radius: 8.5px;
    color: var(--ink);
  }

  .select-trigger.solo {
    border-radius: 8.5px;
  }

  .select-trigger:hover,
  .select-wrap.open .select-trigger {
    background: var(--soft);
  }

  .select-trigger:focus-visible,
  .clear-trigger:focus-visible {
    outline: none;
    box-shadow: inset 0 0 0 2px var(--focus);
  }

  .select-icon,
  .chevron {
    flex: none;
    color: var(--dim);
  }

  .chevron {
    transition: transform 0.15s ease;
  }

  .select-wrap.open .chevron {
    transform: rotate(180deg);
    color: var(--ink-2);
  }

  .badge {
    display: inline-grid;
    place-items: center;
    min-width: 1.25rem;
    height: 1.25rem;
    padding: 0 6px;
    border-radius: var(--pill);
    background: var(--ink);
    color: var(--on-ink);
    font-size: 11.5px;
    font-weight: 750;
    font-variant-numeric: tabular-nums;
  }

  .clear-trigger {
    gap: 5px;
    padding: 0 10px;
    border-inline-start: 1px solid var(--line);
    border-start-end-radius: 8.5px;
    border-end-end-radius: 8.5px;
    color: var(--ink-2);
    font-size: 13px;
  }

  .clear-trigger:hover {
    background: var(--soft);
    color: var(--ink);
  }

  .select-menu {
    position: absolute;
    top: calc(100% + 6px);
    inset-inline-start: 0;
    z-index: 40;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: max(100%, 260px);
    max-width: min(340px, calc(100vw - 32px));
    max-height: min(440px, 70vh);
    overflow-y: auto;
    padding: 6px;
    border-radius: var(--r-md);
    background: var(--raised);
    color: var(--ink);
    box-shadow: 0 0 0 1px var(--line), 0 18px 40px var(--shadow);
  }

  .section {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .heading {
    margin: 2px 0 2px;
    padding: 2px 10px;
    font-size: 11px;
    font-weight: 750;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--dim);
  }

  .divider {
    height: 1px;
    margin: 4px 6px;
    background: var(--line);
  }

  .menu-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    min-height: 34px;
    padding: 4px 10px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--ink-2);
    font-size: 13.5px;
    font-weight: 550;
    text-align: start;
    transition: background-color 0.12s ease, color 0.12s ease;
  }

  .menu-item:hover:not(:disabled),
  .menu-item:focus-visible:not(:disabled) {
    outline: none;
    background: var(--soft);
    color: var(--ink);
  }

  .menu-item.active {
    color: var(--ink);
    font-weight: 650;
  }

  .menu-item:disabled {
    opacity: 0.42;
    cursor: default;
  }

  .item-main {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .lang-text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .lang-text :global(.native) {
    font-size: 15px;
  }

  .box {
    display: inline-grid;
    place-items: center;
    flex: none;
    width: 15px;
    height: 15px;
    border: 1.5px solid var(--line-2);
    border-radius: 4px;
    background: var(--raised);
    color: var(--on-ink);
  }

  .box.some,
  .box.all {
    border-color: var(--ink);
    background: var(--ink);
  }

  .meta {
    flex: none;
    color: var(--dim);
    font-size: 12px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  @media (max-width: 520px) {
    .select-wrap {
      width: 100%;
      justify-content: space-between;
    }

    .select-trigger {
      flex: 1;
      justify-content: space-between;
    }

    .select-trigger .badge {
      margin-inline-end: auto;
    }
  }
</style>
