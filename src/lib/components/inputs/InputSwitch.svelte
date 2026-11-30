<script lang="ts">
    import BaseInput from "./BaseInput.svelte";

    interface Props {
        id: string;
        label?: string;
        wrapDiv?: boolean;
        value: boolean;
        onchange?: (value: boolean) => void;
    }
    let { id, label, wrapDiv, value = $bindable(), onchange }: Props = $props();

    function toggle() {
        value = !value;
        onchange?.(value);
    }
</script>

<BaseInput {id} {label} {wrapDiv}>
    <button
        type="button"
        {id}
        data-testid={`input-${id}`}
        class="switch"
        class:on={value}
        role="switch"
        aria-checked={value}
        aria-label={label ?? id}
        onclick={toggle}
    >
        <span class="thumb"></span>
    </button>
</BaseInput>

<style>
    .switch {
        position: relative;
        width: 46px;
        height: 24px;
        border-radius: 999px;
        border: 1px solid var(--border-default);
        background: var(--bg-input);
        cursor: pointer;
        padding: 0;
        transition: background-color 0.15s ease, border-color 0.15s ease;
    }

    .switch:focus-visible {
        outline: none;
        border-color: var(--color-accent);
        box-shadow: 0 0 0 2px var(--color-accent-bg);
    }

    .switch.on {
        background: var(--color-accent);
        border-color: var(--color-accent);
    }

    .thumb {
        position: absolute;
        top: 2px;
        left: 2px;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        background: var(--color-text-bright);
        transition: transform 0.15s ease, background-color 0.15s ease;
    }

    .switch.on .thumb {
        transform: translateX(22px);
        background: #090b0e;
    }
</style>
