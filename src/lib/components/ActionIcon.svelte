<script lang="ts">
    interface Props {
        /** `def:<name>` preset, image path/URL, or null/undefined for no icon. */
        icon?: string | null;
        size?: 'small' | 'normal';
    }

    let { icon = null, size = 'normal' }: Props = $props();

    const isPreset = $derived(Boolean(icon?.startsWith('def:')));
    const presetName = $derived(isPreset ? icon!.slice(4) : '');
    const isImage = $derived(Boolean(icon) && !isPreset && /^(https?:\/\/|\/|\.\/)/.test(icon!));
</script>

{#if icon && (isPreset || isImage)}
    <span class="action-icon" class:small={size === 'small'} aria-hidden="true">
        {#if isImage}
            <img src={icon} alt="" />
        {:else if presetName === 'move'}
            <svg viewBox="0 0 24 24"><path d="M4 12h15" /><path d="M13 6l6 6-6 6" /></svg>
        {:else if presetName === 'talk'}
            <svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z" /><path d="M8 9h8M8 12h5" /></svg>
        {:else if presetName === 'sleep'}
            <svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" /></svg>
        {:else if presetName === 'magnifier'}
            <svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L20 20" /></svg>
        {:else if presetName === 'medieval-attack'}
            <svg viewBox="0 0 24 24"><path d="M4 4l10 10M20 4L10 14M14 17l3 3M7 17l-3 3M4 4h2M20 4h-2" /></svg>
        {/if}
    </span>
{/if}

<style>
    .action-icon {
        display: inline-grid;
        flex: 0 0 auto;
        place-items: center;
        width: 2.5rem;
        height: 2.5rem;
        border: 1px solid var(--color-accent-border);
        border-radius: 6px;
        background: var(--color-accent-bg);
        color: var(--color-accent);
    }

    .action-icon.small {
        width: 1.75rem;
        height: 1.75rem;
    }

    .action-icon svg {
        width: 1.35rem;
        height: 1.35rem;
        fill: none;
        stroke: currentColor;
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    .action-icon.small svg {
        width: 1rem;
        height: 1rem;
    }

    .action-icon img {
        width: 80%;
        height: 80%;
        object-fit: contain;
    }
</style>
