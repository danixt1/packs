<script lang="ts">
    import type { HTMLSelectAttributes } from "svelte/elements";
    import BaseInput from "./BaseInput.svelte";

    interface Props extends HTMLSelectAttributes{
        id: string;
        label: string;
        wrapDiv?: boolean;
        items: {value:any, title:string}[];
        selected: any;
        disabled?:boolean;
    }
    let { id, label, wrapDiv, items, selected = $bindable(), disabled, ...atts }: Props = $props();
    
</script>

<BaseInput {id} {label} {wrapDiv}>
    <select {id} data-testid={`input-${id}`} bind:value={selected} class="def-select" disabled={disabled} {...atts}>
        {#each items as item (item.value)}
            <option value={item.value}>{item.title}</option>
        {/each}
    </select>
</BaseInput>

<style>
    .def-select {
        width: 100%;
        padding: 0.5rem 2rem 0.5rem 0.65rem;
        background: var(--bg-input);
        border: 1px solid var(--border-default);
        border-radius: 6px;
        cursor: pointer;
        transition: border-color 140ms ease, box-shadow 140ms ease, background-color 140ms ease;
        font: inherit;
        font-size: 0.9rem;
        color: var(--color-text);
        appearance: none;
        background-image: linear-gradient(45deg, transparent 50%, var(--color-accent-dim) 50%),
            linear-gradient(135deg, var(--color-accent-dim) 50%, transparent 50%);
        background-position: calc(100% - 16px) 50%, calc(100% - 11px) 50%;
        background-size: 5px 5px, 5px 5px;
        background-repeat: no-repeat;
    }

    .def-select:hover:not(:disabled) {
        border-color: var(--border-strong);
    }

    .def-select:focus {
        border-color: var(--color-accent);
        box-shadow: 0 0 0 2px var(--color-accent-bg);
        outline: none;
    }

    .def-select option {
        background: var(--bg-panel-solid);
        color: var(--color-text);
    }
</style>
