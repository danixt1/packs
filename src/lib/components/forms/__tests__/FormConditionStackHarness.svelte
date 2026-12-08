<script lang="ts">
    import ContextHost from '#lib/components/ContextHost.svelte';
    import { createContextStack, type ContextFrame } from '#lib/shared/contextStack.svelte.js';
    import type { ConditionalList } from '#lib/types/data/declarative.d.ts';
    import FormCondition from '../FormCondition.svelte';

    interface Props {
        onAfterSubmit?: (condition: ConditionalList) => void;
    }

    let { onAfterSubmit }: Props = $props();
    const stack = createContextStack();

    async function openCondition() {
        const condition = await stack.push<any, ConditionalList>({
            title: 'Add Condition',
            data: { type: 'condition-relational', operator: '==' },
            render: renderCondition
        });
        if (condition) onAfterSubmit?.(condition);
    }
</script>

{#snippet renderCondition(frame: ContextFrame)}
    <FormCondition
        {stack}
        bind:value={frame.draft}
        onCancel={() => frame.cancel()}
        onAfterSubmit={(condition) => frame.resolve(condition)}
    />
{/snippet}

<button type="button" onclick={openCondition}>Open condition</button>
<ContextHost {stack} />
