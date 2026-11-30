<script lang="ts">
    import type { Snippet } from "svelte";

    interface Props {
        onSubmit: () => void;
        /** Adding a onCancel fn creates a Cancel button */
        onCancel?: () => void;
        children:Snippet;
        encapsulate?:boolean
    }
    let { onSubmit, onCancel, children,encapsulate = true }: Props = $props();
</script>

<form onsubmit={(event) => { event.preventDefault(); onSubmit(); }}>
    <div class="capsule">
        {@render children()}
    </div>
    <div class="form-actions">
        <button type="submit">Confirm</button>
        {#if onCancel}
            <button type="button" onclick={onCancel}>Cancel</button>
        {/if}
    </div>
</form>
<style>
    form {
        min-height: 0;
    }
    .capsule{
        position: relative;
        overflow: auto;
    }
    @media screen and (max-width:732px), screen and (min-width:733px) and (max-height:560px){
        form {
            display: flex;
            flex: 1;
            flex-direction: column;
        }
        .capsule{
            flex: 1;
            min-height: 0;
        }
        .form-actions{
            flex: none;
            padding: 0.7rem !important;
        }
    }
    @media screen and (min-width:732px){
        .capsule{
            max-height: 70vh;
        }
    }
    button:focus-visible {
        outline: 2px solid var(--color-accent);
        outline-offset: 2px;
    }
    .form-actions {
        display: flex;
        justify-content: flex-end;
        gap: 0.5rem;
        padding: 0.85rem 1rem;
        border-top: 1px solid var(--border-default);
        background: var(--bg-card);
    }
    button {
        background-color: var(--bg-button);
        color: var(--color-text);
        border: 1px solid var(--border-default);
        border-radius: 6px;
        padding: 0.45rem 0.95rem;
        font: inherit;
        font-size: 0.9rem;
        cursor: pointer;
        transition: background-color 0.15s, border-color 0.15s, color 0.15s;
    }
    button:hover {
        background-color: var(--bg-card-hover);
        border-color: var(--border-strong);
    }
    button[type="submit"] {
        background-color: var(--color-accent-bg);
        border-color: var(--color-accent-border);
        color: var(--color-text-bright);
        font-weight: 600;
    }
    button[type="submit"]:hover {
        background-color: var(--color-accent);
        border-color: var(--color-accent);
        color: #090b0e;
    }
</style>
