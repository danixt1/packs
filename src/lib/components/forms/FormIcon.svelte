<script lang="ts">
    import type { ContextStack } from "#lib/shared/contextStack.svelte.js";
    import type { GetterContextOptions } from "#lib/shared/getterCtx.js";
    import { describeOperand } from "#lib/shared/conditionalList.js";
    import { ACTION_ICON_PRESETS, ACTION_ICON_PRESET_VALUES } from "#lib/shared/actionIcons.js";
    import { InputSelect, InputText } from "#lib/components/inputs/index.js";
    import ActionIcon from "../ActionIcon.svelte";
    import GetterContextProvider from "../GetterContextProvider.svelte";
    import FormGetter from "./FormGetter.svelte";

    type IconMode = 'none' | 'preset' | 'path' | 'getter';
    type IconValue = string | Record<string, any>;

    interface Props {
        id: string;
        label?: string;
        /** Preset (`def:*`), image path/URL, self getter, or undefined for no icon. */
        value?: IconValue;
        stack: ContextStack;
        /** Getter options used when the icon is a getter. Should only allow `self` getters. */
        getterContext: GetterContextOptions;
    }

    let { id, label = 'Icon:', value = $bindable(), stack, getterContext }: Props = $props();

    function modeOf(current: IconValue | undefined): IconMode {
        if (current === undefined || current === '') return 'none';
        if (typeof current === 'object') return 'getter';
        return ACTION_ICON_PRESET_VALUES.has(current) ? 'preset' : 'path';
    }

    const initialValue = value;
    // `string` instead of IconMode because InputSelect binds a plain string.
    let mode = $state<string>(modeOf(initialValue));
    let presetValue = $state<string>(typeof initialValue === 'string' && ACTION_ICON_PRESET_VALUES.has(initialValue) ? initialValue : ACTION_ICON_PRESETS[0].value);
    let pathText = $state(typeof initialValue === 'string' && !ACTION_ICON_PRESET_VALUES.has(initialValue) ? initialValue : '');

    // Keep the bound value in sync with the selected source. Getter values are
    // written only by the getter frame, so a pending getter switch clears stale text.
    $effect(() => {
        if (mode === 'none') {
            value = undefined;
        } else if (mode === 'preset') {
            value = presetValue;
        } else if (mode === 'path') {
            value = pathText.trim() || undefined;
        } else if (typeof value === 'string') {
            value = undefined;
        }
    });

    async function chooseGetter() {
        const result = await stack.push<any, any>({
            title: 'Icon getter',
            data: { val: typeof value === 'object' ? $state.snapshot(value) : undefined },
            render: renderGetterForm,
            meta: { getterContext }
        });

        if (result !== null && result !== undefined) {
            value = result;
        }
    }
</script>

{#snippet renderGetterForm(frame: any)}
    {@const currentVal = frame.draft.val}
    <GetterContextProvider value={frame.meta?.getterContext ?? getterContext}>
        <FormGetter
            {stack}
            frameId={frame.id}
            allowedGetters={['self']}
            value={typeof currentVal === 'object' && currentVal?.type === 'getter' ? currentVal : {}}
            onAfterSubmit={(val) => frame.resolve(val)}
            onCancel={() => frame.cancel()}
        />
    </GetterContextProvider>
{/snippet}

<div class="icon-form">
    <InputSelect
        id={`${id}-mode`}
        label={label}
        wrapDiv
        bind:selected={mode}
        items={[
            { title: 'No icon', value: 'none' },
            { title: 'Preset icon', value: 'preset' },
            { title: 'Path or URL', value: 'path' },
            { title: 'Getter (self)', value: 'getter' }
        ]}
    />

    {#if mode === 'preset'}
        <InputSelect
            id={`${id}-preset`}
            label="Preset:"
            wrapDiv
            bind:selected={presetValue}
            items={[...ACTION_ICON_PRESETS]}
        />
    {:else if mode === 'path'}
        <InputText
            id={`${id}-path`}
            label="Path or URL:"
            wrapDiv
            bind:value={pathText}
            autocomplete="off"
            placeholder="https://... , /icons/sword.svg"
        />
    {:else if mode === 'getter'}
        <button type="button" class="getter-button" data-testid={`${id}-getter`} onclick={chooseGetter}>
            {typeof value === 'object' ? describeOperand(value) : 'Choose getter'}
        </button>
    {/if}

    {#if typeof value === 'string' && value}
        <div class="preview">
            <span>Preview:</span>
            <ActionIcon icon={value} size="small" />
        </div>
    {/if}
</div>

<style>
    .icon-form {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }
    .getter-button {
        width: 100%;
        background-color: var(--bg-button);
        color: var(--color-text);
        border: var(--border-subtle) 1px solid;
        border-radius: 4px;
        padding: 0.5rem 1rem;
        cursor: pointer;
    }
    .getter-button:hover {
        background-color: var(--bg-card-hover);
        border-color: var(--color-accent);
    }
    .preview {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        color: var(--color-accent-dim);
    }
</style>
