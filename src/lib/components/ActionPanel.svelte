<script lang="ts">
    import type { ActionOption } from "#lib/engine/index.js";
    import ActionIcon from "./ActionIcon.svelte";

    const {action,executeAction}:{action:ActionOption,executeAction:(action:ActionOption)=>void} = $props();

</script>

<button type="button" class="action-card" 
disabled={action.locked} onclick={()=>executeAction(action)}
aria-label="action">
    <ActionIcon icon={action.icon} />
    <span class="action-body">
        <span class="action-title">{action.name}</span>
        <small>{action.description ?? 'No description available.'}</small>
        <strong>{action.executionTime} min</strong>
    </span>
</button>

<style>
	.action-card {
		display: flex;
		align-items: flex-start;
		gap: 0.75rem;
		width: 100%;
		border: 1px solid var(--border-default);
		border-radius: 6px;
		background: var(--bg-card);
		color: var(--color-text-bright);
		padding: 0.85rem;
		text-align: left;
		cursor: pointer;
		transition: background-color 140ms ease, border-color 140ms ease;
	}

	.action-card:hover:not(:disabled) {
		border-color: var(--color-accent);
		background: var(--bg-card-hover);
	}

	.action-card:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}

	.action-body {
		display: grid;
		gap: 0.35rem;
		min-width: 0;
		flex: 1 1 auto;
	}

	.action-title {
		font-weight: 800;
	}

	.action-card small {
		color: var(--color-accent-dim);
		line-height: 1.45;
	}

	.action-card strong {
		color: var(--color-accent);
		font-size: 0.78rem;
	}
</style>
