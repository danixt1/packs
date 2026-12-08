<script lang="ts">
    import ContextHost from '#lib/components/ContextHost.svelte';
    import { createContextStack, type ContextFrame } from '#lib/shared/contextStack.svelte.js';
    import type { EffectFomAction } from '#lib/types/data/declarative.d.ts';
    import type { GetterContextOptions } from '#lib/shared/getterCtx.js';
    import GetterContextProvider from '../../GetterContextProvider.svelte';
    import type { WorldEditor } from '#lib/shared/worldEditor.js';
    import FormEffect from '../FormEffect.svelte';

    interface Props {
        onAfterSubmit?: (effect: EffectFomAction) => void;
        initialValue?: EffectFomAction;
        getterContextValue?: Omit<GetterContextOptions, 'editor'> & { editor?: WorldEditor };
    }

    let { onAfterSubmit, initialValue, getterContextValue }: Props = $props();
    const stack = createContextStack();
    let value = $state<EffectFomAction>({ type: 'event', event: '' });

    $effect(() => {
        if (initialValue) value = initialValue;
    });

    async function openEffect() {
        const effect = await stack.push<EffectFomAction, EffectFomAction>({
            title: 'Edit Effect',
            data: value,
            render: renderEffect
        });
        if (effect) value = effect;
    }
</script>

{#snippet renderEffect(frame: ContextFrame<EffectFomAction, EffectFomAction>)}
    <GetterContextProvider value={getterContextValue as GetterContextOptions | undefined}>
        <FormEffect
            bind:value={frame.draft}
            {stack}
            onCancel={() => frame.cancel()}
            onAfterSubmit={(effect) => {
                onAfterSubmit?.(effect);
                frame.resolve(effect);
            }}
        />
    </GetterContextProvider>
{/snippet}

<button type="button" onclick={openEffect}>Open effect</button>
<ContextHost {stack} />
