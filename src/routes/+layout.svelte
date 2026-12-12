<script lang="ts">
	import favicon from '#lib/assets/favicon.svg';
    import { type NotifyData, notificationsCallbacks } from '#lib/notify.js';
    import Notification from '#lib/components/Notification.svelte';

	let { children } = $props();
	let notifications = $state<NotifyData[]>([]);

	function addNewNotification(data: NotifyData) {
		notifications = [...notifications, data];
	}

	function removeNotification(index: number) {
		notifications = notifications.filter((_, i) => i !== index);
	}

	notificationsCallbacks(addNewNotification);
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>
<div class="popup-messages">
    {#each notifications as notification, idx (notification)}
        <Notification
            data={notification}
            onClose={() => removeNotification(idx)}
            index={idx}
        />
    {/each}
</div>
<div class="page-layout">
	{@render children()}

</div>

<style>
	:root {
		color-scheme: dark;

		/* Primary palette — Ink Black + Crisp White + Cool Blue IDE accent */
		--color-accent: #4fa3ff;
		--color-accent-light: #93c5fd;
		--color-accent-dim: #9ca3af;
		--color-accent-bg: rgba(79, 163, 255, 0.14);
		--color-accent-bg-subtle: rgba(79, 163, 255, 0.08);
		--color-accent-border: rgba(79, 163, 255, 0.55);
		--color-text: #f3f4f6;
		--color-text-bright: #ffffff;
		--color-danger: #f87171;
		--color-danger-bg: rgba(248, 113, 113, 0.14);
		--color-danger-border: rgba(248, 113, 113, 0.45);
		--color-success: #34d399;

		/* Backgrounds */
		--bg-base: #090b0e;
		--bg-panel: #101318;
		--bg-panel-solid: #11151b;
		--bg-card: #141921;
		--bg-input: #0b0e13;
		--bg-button: #181d25;
		--bg-card-hover: #212834;
		--bg-dialog: #0d1016;
		--bg-overlay: rgba(9, 11, 14, 0.96);

		/* Borders */
		--border-subtle: #232a35;
		--border-default: #2e3746;
		--border-strong: #475569;
	}

	:global(*) {
		scrollbar-color: #364152 #0d1016;
		scrollbar-width: thin;
	}

	:global(*::-webkit-scrollbar) {
		width: 0.5rem;
		height: 0.5rem;
	}

	:global(*::-webkit-scrollbar-track) {
		background: #0d1016;
	}

	:global(*::-webkit-scrollbar-thumb) {
		border: 1px solid #0d1016;
		border-radius: 999px;
		background: #364152;
	}

	:global(*::-webkit-scrollbar-thumb:hover) {
		background: var(--color-accent);
	}
	:global(mark){
		background: var(--color-accent-bg);
		color: var(--color-accent);
	}
	:global(body) {
		margin: 0;
		min-width: 320px;
		background: var(--bg-base);
		color: var(--color-text);
		font-family:
			Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
	}
	:global(.def-input){
		box-sizing: border-box;
		width: 100%;
		border: 1px solid var(--border-default);
		border-radius: 6px;
		padding: 0.5rem 0.65rem;
		color: var(--color-text);
		background: var(--bg-input);
		font: inherit;
		transition: border-color 140ms ease, box-shadow 140ms ease, background-color 140ms ease;
	}
	:global(.def-input:hover:not(:disabled)){
		border-color: var(--border-strong);
	}
	:global(.def-input:focus){
		border-color: var(--color-accent);
		box-shadow: 0 0 0 2px var(--color-accent-bg);
		outline: none;
	}
	:global(.def-label){
		color: var(--color-text-bright);
		font-size: 0.875rem;
		font-weight: 600;
	}
	:global(.form-group){
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		padding: 0.85rem 1rem;
	}
	.page-layout {
		display: flex;
		flex-direction: column;
		min-height: 100vh;
		min-height: 100dvh;
		overflow: hidden;
		box-sizing: border-box;
	}
</style>
