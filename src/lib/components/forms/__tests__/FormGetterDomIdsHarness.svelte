<script lang="ts">
    import { createContextStack } from '#lib/shared/contextStack.svelte.js';
    import ContextHost from '#lib/components/ContextHost.svelte';
    import type { ContextFrame } from '#lib/shared/contextStack.svelte.js';
    import FormGetter from '../FormGetter.svelte';

    const stack = createContextStack();
    async function openFirstGetter() {
        await stack.push({ title: 'First getter', data: {}, render: renderGetter });
    }
    async function openSecondGetter() {
        await stack.push({ title: 'Second getter', data: {}, render: renderGetter });
    }
</script>

{#snippet renderGetter(frame: ContextFrame)}
    <FormGetter frameId={frame.id} bind:value={frame.draft} />
{/snippet}

<button type="button" onclick={openFirstGetter}>Open first getter</button>
<button type="button" onclick={openSecondGetter}>Open second getter</button>
<ContextHost {stack} />
