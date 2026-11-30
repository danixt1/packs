<script lang="ts">
    interface Props {
        text: string;
        onclick: () => void;
        disabled?: boolean;
    }
    let {text, onclick, disabled = false}:Props = $props();
</script>
<div class="editor-btn">
    <button type="button" class="btn btn-primary" disabled={disabled} onclick={onclick}>{text}</button>
</div>
<style>
    .editor-btn{
        width: 100%;
    }
    button{
        width: 100%;
        height: 36px;
        margin-right: 5px;
        background-color: var(--bg-button);
        color: var(--color-text);
        border: 1px solid var(--border-default);
        border-radius: 6px;
        padding: 0.35rem 0.75rem;
        font: inherit;
        cursor: pointer;
        transition: background-color 0.15s, border-color 0.15s;
    }
    button:focus-visible {
        outline: 2px solid var(--color-accent);
        outline-offset: 2px;
    }
    button:hover:not(:disabled) {
        background-color: var(--bg-card-hover);
        border-color: var(--color-accent);
    }
    
</style>