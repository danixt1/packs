<script lang="ts">
    interface Props {
        text: string;
        onClick: () => void;
        disabled?: boolean;
    }
    let {text, onClick, disabled = false}:Props = $props();
</script>
<div class="btn-create">
    <button type="button" class="btn btn-primary" disabled={disabled} onclick={onClick}>{text}</button>
</div>

<style>
    .btn-create{
        display: flex;
        justify-content: center;
    }
    .btn-create button{
        height: 34px;
        width: 50%;
    }
    
    button {
        margin-right: 5px;
        background-color: var(--bg-button);
        color: var(--color-text-bright);
        border: 1px solid var(--border-default);
        border-radius: 6px;
        padding: 0.35rem 0.75rem;
        font: inherit;
        font-weight: 500;
        cursor: pointer;
        transition: background-color 0.15s, border-color 0.15s;
    }
    button:focus-visible {
        outline: 2px solid var(--color-accent);
        outline-offset: 2px;
    }
    button:hover:not(:disabled) {
        background-color: var(--color-accent-bg);
        border-color: var(--color-accent);
    }
</style>