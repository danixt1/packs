<script lang="ts">
    import ContextHost from '#lib/components/ContextHost.svelte';
    import { createContextStack, type ContextFrame } from '#lib/shared/contextStack.svelte.js';
    import type { GetterContextOptions } from '#lib/shared/getterCtx.js';
    import GetterContextProvider from '../../GetterContextProvider.svelte';
    import FormAutonomy from '../FormAutonomy.svelte';

    interface Props {
        onAfterSubmit?: (autonomy: Record<string, any>) => void;
        getterContextValue?: GetterContextOptions;
    }

    let { onAfterSubmit, getterContextValue }: Props = $props();
    const stack = createContextStack();
    let autonomy = $state<Record<string, any>>({ enable: true, rules: [], goals: [] });

    async function openAutonomy() {
        const result = await stack.push<Record<string, any>, Record<string, any>>({
            title: 'Configure Autonomy',
            data: $state.snapshot(autonomy),
            render: renderAutonomy
        });
        if (result) {
            autonomy = result;
            onAfterSubmit?.(result);
        }
    }
</script>

{#snippet renderAutonomy(frame: ContextFrame)}
    <GetterContextProvider value={getterContextValue}>
        <FormAutonomy
            bind:value={frame.draft}
            {stack}
            actions={[]}
            onCancel={() => frame.cancel()}
            onAfterSubmit={(data) => frame.resolve(data)}
        />
    </GetterContextProvider>
{/snippet}

<button type="button" onclick={openAutonomy}>Open autonomy</button>
<ContextHost {stack} />
