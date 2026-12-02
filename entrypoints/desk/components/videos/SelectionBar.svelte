<script lang="ts">
  import { defaultSessionName } from "../../../../lib/engine/savedSessions";
  import { duration } from "../../../../lib/format";

  let {
    count,
    seconds,
    onsave,
    onclear,
    onclose,
    onstart,
  }: {
    count: number;
    seconds: number;
    onsave: (name: string, closeTabs: boolean) => Promise<void>;
    onclear: () => void;
    onclose: () => void;
    onstart: () => void;
  } = $props();

  let naming = $state(false);
  let name = $state("");
  let closeAfterSave = $state(false);
  let busy = $state(false);
  let input = $state<HTMLInputElement>();

  $effect(() => {
    if (naming) input?.focus();
  });

  function cancel() {
    naming = false;
    name = "";
    closeAfterSave = false;
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    await onsave(name.trim(), closeAfterSave);
    busy = false;
    cancel();
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === "Escape") cancel();
  }
</script>

<div class="bar" role="region" aria-label="Selected videos">
  {#if naming}
    <form class="naming" onsubmit={submit}>
      <input
        bind:this={input}
        bind:value={name}
        class="name-input"
        placeholder={defaultSessionName()}
        aria-label="Session name"
        {onkeydown}
      />
      <label class="close-check">
        <input type="checkbox" bind:checked={closeAfterSave} />
        <span>Close tabs</span>
      </label>
      <button class="btn inverse small" type="submit" disabled={busy}>
        {closeAfterSave ? "Save & close" : "Save session"}
      </button>
      <button class="btn ghost small" type="button" onclick={cancel}>Cancel</button>
    </form>
  {:else}
    <span class="count">{count} selected · {duration(seconds)}</span>
    <button class="btn ghost small" type="button" onclick={onclear} title="Clear selection (Esc)">Clear</button>
    <button class="btn ghost small" type="button" onclick={() => (naming = true)}>Save</button>
    <button class="btn ghost small" type="button" onclick={onclose}>Close tabs</button>
    <button class="btn inverse small" type="button" onclick={onstart}>Start →</button>
  {/if}
</div>

<style>
  .inverse {
    background: var(--on-ink);
    color: var(--ink);
  }

  .bar :focus-visible {
    outline-color: var(--on-ink);
  }

  .bar {
    position: fixed;
    bottom: 22px;
    left: 50%;
    z-index: 20;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 10px;
    width: max-content;
    max-width: calc(100vw - 32px);
    padding: 8px 8px 8px 20px;
    transform: translateX(-50%);
    border-radius: 24px;
    background: var(--ink);
    color: var(--on-ink);
    font-weight: 600;
    box-shadow: 0 14px 30px var(--shadow);
  }

  .count {
    margin-right: auto;
    white-space: nowrap;
  }

  .bar:has(.naming) {
    padding: 8px;
  }

  .naming {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }

  .name-input {
    min-width: min(16rem, 60vw);
    min-height: 2.25rem;
    padding: 0 14px;
    border: 0;
    border-radius: var(--pill);
    background: var(--bg);
    color: var(--ink);
    font-size: 15px;
  }

  .close-check {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding-inline: 6px;
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
  }

  .close-check input {
    accent-color: var(--on-ink);
    cursor: pointer;
  }
</style>
