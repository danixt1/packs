<script lang="ts">
    import type { ActionOption } from "#lib/engine/index.js";

    const {action,executeAction}:{action:ActionOption,executeAction:(action:ActionOption)=>void} = $props();

</script>

<button type="button" class="action-card" 
disabled={action.locked} onclick={()=>executeAction(action)}
aria-label="action">
    <span>{action.name}</span>
    <small>{action.description ?? 'No description available.'}</small>
    <strong>{action.executionTime} min</strong>
</button>

<style>
	.action-card {
		display: grid;
		gap: 0.35rem;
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

	.action-card span {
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
