<script lang="ts">
    import { onMount } from 'svelte';
    import type { ContextStack } from '#lib/shared/contextStack.svelte.js';
    import { showError, showInfo, showSucess } from '#lib/notify.js';
    import type { VariableDeclarator } from '#lib/types/data/declarative.d.ts';
    import { listenForWorldEditorContextsChanged } from '#lib/shared/worldEditorContextEvents.js';
    import { listenForWorldEditorVariablesChanged } from '#lib/shared/worldEditorVariableEvents.js';
    import type { WorldEditor, VariableCreationTarget, VariableCreationTargetKind } from '#lib/shared/worldEditor.js';
    import Form from '../Form.svelte';
    import FormVar from '../forms/FormVar.svelte';
    import InputMultipleItems, { type ItemSelection } from './InputMultipleItems.svelte';
    import InputText from './InputText.svelte';

    interface Props {
        id: string;
        label?: string;
        value: string;
        suggestions?: string[];
        getSuggestions?: () => string[];
        editor?: WorldEditor;
        targetKind?: VariableCreationTargetKind;
        getTargetKind?: () => VariableCreationTargetKind | undefined;
        stack?: ContextStack;
        required?: boolean;
        wrapDiv?: boolean;
    }

    let {
        id,
        label = 'Variable:',
        value = $bindable(),
        suggestions = [],
        getSuggestions,
        editor,
        targetKind,
        getTargetKind,
        stack,
        required,
        wrapDiv
    }: Props = $props();

    let variableRevision = $state(0);
    let targets = $derived.by(() => {
        variableRevision;
        const kind = getTargetKind?.() ?? targetKind;
        return editor && kind ? editor.getVariableCreationTargets(kind) : [];
    });
    let currentSuggestions = $derived.by(() => {
        variableRevision;
        return getSuggestions?.() ?? suggestions;
    });
    let normalizedName = $derived(String(value ?? '').trim());
    let activeTargetKind = $derived(getTargetKind?.() ?? targetKind);
    let unresolved = $derived(Boolean(normalizedName && activeTargetKind && (!targets.length || !targets.some(target => target.variableNames.includes(normalizedName)))));
    let canCreate = $derived(Boolean(editor && stack && activeTargetKind && normalizedName && !normalizedName.includes(' ') && targets.some(target => !target.variableNames.includes(normalizedName))));

    onMount(() => {
        if (!editor) return;
        const worldId = editor.worldId ?? editor.worldName;
        const stopVariables = listenForWorldEditorVariablesChanged(worldId, () => variableRevision++);
        const stopContexts = listenForWorldEditorContextsChanged(worldId, () => variableRevision++);
        return () => {
            stopVariables();
            stopContexts();
        };
    });

    function resolveTargetKind(kind:VariableCreationTargetKind):VariableCreationTargetKind {
        if(kind !== 'character' && kind !== 'character/place') return kind;
        const currentSelection = editor?.getVariableCreationTargets(kind) ?? [];
        return currentSelection.length && currentSelection.every(target => target.id.startsWith('place:'))
            ? 'place'
            : 'character';
    }

    async function openVariableCreator() {
        const selectedKind = getTargetKind?.() ?? targetKind;
        if (!editor || !stack || !selectedKind || !normalizedName) return;
        const creationKind = resolveTargetKind(selectedKind);
        const creationTargets = editor.getVariableCreationTargets(creationKind);
        const initialVariable: VariableDeclarator = { name: normalizedName, type: 'string', value: '' };
        const created = await stack.push<any, VariableDeclarator>({
            title: `Create ${normalizedName}`,
            data: {
                variable: initialVariable,
                targets: [] as ItemSelection[],
                contextPaths: editor.getVariableContexts(normalizedName)
            },
            render: renderVariableForm,
            meta: { targetKind: creationKind, selectableTargets: creationTargets.map(target => ({
                name: target.id,
                title: target.title,
                parent: null,
                disabled: target.variableNames.includes(normalizedName)
            })) }
        });
        if (created) variableRevision++;
    }

    function commitVariable(frame: any) {
        if (!editor || !frame.meta?.targetKind) return;
        const selectedIds = (frame.draft.targets as ItemSelection[]).map(selection => selection.name);
        if (!selectedIds.length) {
            showError('Select at least one object for this variable');
            return;
        }
        try {
            const result = editor.createVariableOnTargets(
                frame.draft.variable as VariableDeclarator,
                frame.meta.targetKind,
                selectedIds,
                frame.draft.contextPaths as string[]
            );
            if (result.created.length) {
                showSucess(`Variable created on ${result.created.length} ${result.created.length === 1 ? 'object' : 'objects'}`);
            }
            if (result.skipped.length) {
                showInfo(`Skipped ${result.skipped.length} ${result.skipped.length === 1 ? 'object' : 'objects'} that already have this variable`);
            }
            if (!result.created.length) {
                showInfo('Every selected object already has this variable');
            }
            frame.resolve(frame.draft.variable);
        } catch (error) {
            showError(error instanceof Error ? error.message : 'Unable to create this variable');
        }
    }
</script>

{#snippet renderVariableForm(frame: any)}
    <Form onSubmit={() => commitVariable(frame)} onCancel={() => frame.cancel()}>
        <div class="variable-form-fields">
            <FormVar
                bind:value={frame.draft.variable}
                bind:contextPaths={frame.draft.contextPaths}
                editor={editor}
                allowPaired={frame.meta?.targetKind === 'character'}
                idPrefix={frame.id}
                writeFormPropsTo={{}}
            />
        </div>
        <div class="target-picker">
            <h3>Objects that will receive this variable</h3>
            <p>The variable will be added to each selected object. Existing declarations are skipped.</p>
            <InputMultipleItems
                id={`${frame.id}-variable-targets`}
                label="Search available objects"
                placeholder="Search objects..."
                items={frame.meta?.selectableTargets ?? []}
                bind:value={frame.draft.targets}
            />
        </div>
    </Form>
{/snippet}

{#snippet inputContent()}
    <label class="def-label input-label" for={id}>{label}</label>
    <div class="variable-control">
        <InputText {id} bind:value suggestions={currentSuggestions} {required} autocomplete="off" />
        {#if canCreate}
            <button
                type="button"
                class="create-variable"
                aria-label={`Create variable ${normalizedName}`}
                title="Create this variable on eligible objects"
                data-testid={`create-variable-${id}`}
                onclick={openVariableCreator}
            >+</button>
        {/if}
    </div>
    {#if unresolved}
        <p class="variable-warning" role="status" data-testid={`variable-warning-${id}`}>
            {targets.length
                ? `This variable does not exist on any available ${activeTargetKind} object in the current context.`
                : `No ${activeTargetKind === 'world' ? 'world variable target' : `available ${activeTargetKind} objects`} in the current context can receive this variable.`}
        </p>
    {/if}
{/snippet}

{#if wrapDiv}
    <div class="form-group">{@render inputContent()}</div>
{:else}
    {@render inputContent()}
{/if}

<style>
    .input-label {
        display: block;
        margin-bottom: 0.25rem;
    }

    .variable-control {
        display: flex;
        align-items: stretch;
        gap: 0.35rem;
    }

    .variable-control :global(.input-with-suggestions) {
        flex: 1;
        min-width: 0;
    }

    .create-variable {
        flex: 0 0 2.5rem;
        min-width: 2.5rem;
        border: 1px solid var(--border-strong);
        border-radius: 6px;
        color: var(--color-text);
        background: var(--bg-button);
        font: inherit;
        font-size: 1.25rem;
        font-weight: 700;
        cursor: pointer;
    }

    .create-variable:hover {
        border-color: var(--color-accent);
        background: var(--bg-card-hover);
    }

    .create-variable:focus-visible {
        outline: 2px solid var(--color-accent);
        outline-offset: 2px;
    }

    .variable-warning {
        margin: 0.35rem 0 0;
        padding-left: 0.5rem;
        border-left: 3px solid var(--border-strong);
        color: var(--color-accent);
        font-size: 0.85rem;
    }

    .target-picker {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        margin: 0.75rem 0;
    }

    .variable-form-fields :global(.form-group) {
        padding: 0;
    }

    .target-picker h3,
    .target-picker p {
        margin: 0;
    }

    .target-picker p {
        color: var(--color-accent-dim);
        font-size: 0.85rem;
    }
</style>
