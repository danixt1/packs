<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		eyebrow?: string;
		title: string;
		actions?: Snippet;
	}

	let { eyebrow, title, actions }: Props = $props();
</script>

<header class="route-header">
	<div class="route-heading">
		{#if eyebrow}
			<span class="route-eyebrow">{eyebrow}</span>
		{/if}
		<h1 class="route-title" title={title}>{title}</h1>
	</div>
	{#if actions}
		<div class="route-actions">
			{@render actions()}
		</div>
	{/if}
</header>

<style>
	.route-header {
		position: relative;
		z-index: 20;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		box-sizing: border-box;
		min-width: 0;
		padding: 0.5rem clamp(0.75rem, 2.5vw, 1.5rem);
		border-bottom: 1px solid var(--border-default);
	}

	/* width: 0 keeps the long title out of the header's intrinsic width, so the heading flexes to the free space instead. */
	.route-heading {
		display: flex;
		flex: 1 1 auto;
		align-items: baseline;
		gap: 0.6rem;
		width: 0;
		min-width: 0;
	}

	.route-eyebrow {
		min-width: 0;
		overflow: hidden;
		color: var(--color-accent);
		font-size: 0.68rem;
		font-weight: 800;
		letter-spacing: 0.1em;
		text-overflow: ellipsis;
		text-transform: uppercase;
		white-space: nowrap;
	}

	.route-title {
		min-width: 0;
		margin: 0;
		overflow: hidden;
		color: var(--color-text-bright);
		font-size: clamp(0.9rem, 1.4vw, 1.05rem);
		font-weight: 600;
		line-height: 1.3;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.route-actions {
		display: flex;
		align-items: center;
		flex-shrink: 0;
		gap: 0.4rem;
	}

	/* Only direct children are styled, so dropdown menus rendered inside the actions keep their own styles. */
	.route-actions > :global(button) {
		min-height: 2rem;
		border: 1px solid var(--border-default);
		border-radius: 6px;
		background: var(--bg-button);
		color: var(--color-text);
		padding: 0.3rem 0.7rem;
		font: inherit;
		font-size: 0.85rem;
		line-height: 1.2;
		cursor: pointer;
		transition: background 140ms ease, border-color 140ms ease;
	}

	.route-actions > :global(button:hover) {
		border-color: var(--color-accent);
		background: var(--bg-card-hover);
		color: var(--color-text-bright);
	}
</style>
