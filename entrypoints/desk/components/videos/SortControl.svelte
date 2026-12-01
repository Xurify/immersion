<script lang="ts">
  import { tick } from "svelte";
  import {
    SORT_OPTIONS,
    sortDirectionText,
    type SortDirection,
    type VideoSortKey,
  } from "./sort";

  let {
    sortKey,
    sortDir,
    onkey,
    ondirection,
  }: {
    sortKey: VideoSortKey;
    sortDir: SortDirection;
    onkey: (key: VideoSortKey) => void;
    ondirection: () => void;
  } = $props();

  let open = $state(false);
  let wrap = $state<HTMLDivElement>();
  let trigger = $state<HTMLButtonElement>();
  let menu = $state<HTMLDivElement>();

  const activeLabel = $derived(SORT_OPTIONS.find((option) => option.id === sortKey)?.label ?? "Tab order");
  const directionLabel = $derived(sortDirectionText(sortKey, sortDir));

  function menuButtons(): HTMLButtonElement[] {
    return menu ? [...menu.querySelectorAll<HTMLButtonElement>("[role='menuitemradio']")] : [];
  }

  async function openMenu(focusTarget: "selected" | "first" | "last" = "selected") {
    open = true;
    await tick();
    const buttons = menuButtons();
    if (!buttons.length) return;
    if (focusTarget === "first") {
      buttons[0]?.focus();
    } else if (focusTarget === "last") {
      buttons[buttons.length - 1]?.focus();
    } else {
      const selected = buttons.find((button) => button.getAttribute("aria-checked") === "true") ?? buttons[0];
      selected?.focus();
    }
  }

  function toggleMenu() {
    if (open) open = false;
    else void openMenu("selected");
  }

  function choose(key: VideoSortKey) {
    onkey(key);
    open = false;
    trigger?.focus();
  }

  function onTriggerKeydown(event: KeyboardEvent) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      void openMenu("selected");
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
      const next = (currentIndex + 1) % buttons.length;
      buttons[next]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      const previous = (currentIndex - 1 + buttons.length) % buttons.length;
      buttons[previous]?.focus();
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

<div class="sort-wrap" class:open bind:this={wrap}>
  <button
    type="button"
    class="sort-trigger"
    bind:this={trigger}
    aria-haspopup="menu"
    aria-expanded={open}
    aria-label="Sort videos by: {activeLabel}"
    onclick={toggleMenu}
    onkeydown={onTriggerKeydown}
  >
    <svg class="sort-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path
        d="M5 3v10M5 3 3 5M5 3l2 2M11 13V3M11 13l-2-2M11 13l2-2"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
    <span class="sort-label">{activeLabel}</span>
    <svg class="sort-chevron" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
      <path d="M3 4.5 6 7.5l3-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  </button>

  <button
    type="button"
    class="sort-dir"
    onclick={ondirection}
    aria-label="Sort order: {directionLabel}. Reverse"
    title="Reverse sort order"
  >
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
      {#if sortDir === "asc"}
        <path
          d="M4 3v10M4 13l-2-2M4 13l2-2M8.5 4.5h2.5M8.5 8h4.5M8.5 11.5h6"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      {:else}
        <path
          d="M4 3v10M4 13l-2-2M4 13l2-2M8.5 4.5h6M8.5 8h4.5M8.5 11.5h2.5"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      {/if}
    </svg>
    <span>{directionLabel}</span>
  </button>

  {#if open}
    <div
      class="sort-menu"
      role="menu"
      aria-label="Sort videos by"
      tabindex="-1"
      bind:this={menu}
      onkeydown={onMenuKeydown}
    >
      {#each SORT_OPTIONS as option (option.id)}
        {@const active = option.id === sortKey}
        <button
          type="button"
          class="sort-option"
          class:active
          role="menuitemradio"
          aria-checked={active}
          onclick={() => choose(option.id)}
        >
          <span>{option.label}</span>
          {#if active}
            <svg class="check-icon" viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
              <path d="M2.5 7.3 5.5 10.3 11.5 3.8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          {/if}
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .sort-wrap {
    position: relative;
    display: inline-flex;
    align-items: stretch;
    min-height: 2.375rem;
    border: 1.5px solid var(--line);
    border-radius: 10px;
    background: var(--raised);
    transition: border-color 0.15s ease;
  }

  .sort-wrap:hover,
  .sort-wrap.open {
    border-color: color-mix(in srgb, var(--ink) 28%, var(--line));
  }

  .sort-trigger,
  .sort-dir {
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

  .sort-trigger {
    gap: 7px;
    padding: 0 10px 0 11px;
    border-start-start-radius: 8.5px;
    border-end-start-radius: 8.5px;
    color: var(--ink);
  }

  .sort-trigger:hover,
  .sort-wrap.open .sort-trigger {
    background: var(--soft);
  }

  .sort-trigger:focus-visible,
  .sort-dir:focus-visible {
    outline: none;
    box-shadow: inset 0 0 0 2px var(--focus);
  }

  .sort-icon,
  .sort-chevron {
    flex: none;
    color: var(--dim);
  }

  .sort-chevron {
    transition: transform 0.15s ease;
  }

  .sort-wrap.open .sort-chevron {
    transform: rotate(180deg);
    color: var(--ink-2);
  }

  .sort-label {
    min-width: 0;
  }

  .sort-dir {
    gap: 5px;
    padding: 0 10px;
    border-inline-start: 1px solid var(--line);
    border-start-end-radius: 8.5px;
    border-end-end-radius: 8.5px;
    color: var(--ink-2);
    font-size: 13px;
  }

  .sort-dir:hover {
    background: var(--soft);
    color: var(--ink);
  }

  .sort-menu {
    position: absolute;
    top: calc(100% + 6px);
    inset-inline-start: 0;
    z-index: 40;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: max(100%, 190px);
    padding: 5px;
    border-radius: var(--r-md);
    background: var(--raised);
    color: var(--ink);
    box-shadow: 0 0 0 1px var(--line), 0 18px 40px var(--shadow);
  }

  .sort-option {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    min-height: 34px;
    padding: 0 10px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--ink-2);
    font-size: 13.5px;
    font-weight: 550;
    text-align: start;
    transition: background-color 0.12s ease, color 0.12s ease;
  }

  .sort-option:hover,
  .sort-option:focus-visible {
    outline: none;
    background: var(--soft);
    color: var(--ink);
  }

  .sort-option.active {
    background: color-mix(in srgb, var(--soft) 75%, transparent);
    color: var(--ink);
    font-weight: 700;
  }

  .sort-option.active:hover,
  .sort-option.active:focus-visible {
    background: var(--soft);
  }

  .check-icon {
    flex: none;
    color: var(--ink);
  }

  @media (max-width: 520px) {
    .sort-wrap {
      width: 100%;
      justify-content: space-between;
    }

    .sort-trigger {
      flex: 1;
      justify-content: space-between;
    }

    .sort-label {
      margin-inline-end: auto;
    }
  }
</style>
