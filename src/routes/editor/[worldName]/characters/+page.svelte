<script lang="ts">
    import { onMount } from 'svelte';
    import { getCurrentWorldEditor } from "#lib/shared/worldEditor.js";
    import { listenForWorldEditorContextsChanged } from "#lib/shared/worldEditorContextEvents.js";
    import { page } from '$app/state';
    import { showError, showSucess } from "#lib/notify.js";
    import type { Character } from "#lib/types/data/declarative.d.ts";

    //Components
    import { InputText, InputCard } from "#lib/components/inputs/index.js";
    import ObjectTable from "#lib/components/ObjectTable.svelte";
    import BaseInput from "#lib/components/inputs/BaseInput.svelte";
    import EditorWrapper from "#lib/components/EditorWrapper.svelte";
    import ButtonEditorCreate from "#lib/components/editor/ButtonEditorCreate.svelte";
    import Form from "#lib/components/Form.svelte";
    import Popup from "#lib/components/Popup.svelte";
    import ListVars from "#lib/components/lists/ListVars.svelte";
    import InputSwitch from "#lib/components/inputs/InputSwitch.svelte";
    import FormAutonomy from "#lib/components/forms/FormAutonomy.svelte";
    import ContextMembershipInput from "#lib/components/editor/ContextMembershipInput.svelte";
    import ContextHost from "#lib/components/ContextHost.svelte";
    import GetterContextProvider from "#lib/components/GetterContextProvider.svelte";
    import { createContextStack } from "#lib/shared/contextStack.svelte.js";
    import type { GetterContextOptions } from "#lib/shared/getterCtx.js";

    type CharacterFormData = Character & {
        oid?: string;
        _baseOID?: string;
        _contextPaths: string[];
        _variableContexts: Record<string, string[]>;
    };

    let editor = getCurrentWorldEditor(page.params.worldName);
    let labelsInfo = $state(editor.getLabels());
    let characters = $state(editor.getCharacters());
    let knowVars = $derived(Array.from(new Set(characters.map(e =>e.vars.map(a =>a.name)).flat())))
    const stack = createContextStack();

    onMount(() => listenForWorldEditorContextsChanged(page.params.worldName ?? '', () => {
        characters = editor.getCharacters();
        labelsInfo = editor.getLabels();
    }));
    let autonomyGetterContext:GetterContextOptions = $state({
        allowedGetters:['self','runtime','world'],
        allowedObjects:['autonomy','character','character/place'],
        selfMetadata:'character',
        editor:editor,
    });
    let charsList = $derived(characters.map((character) => ({
            Id: character.id,
            Name: character.name,
            Labels: character.labels?.join(', ') ?? '',
            Variables: character.vars.map((v) => `${v.name}`).join(', '),
            Autonomy: character.autonomy
                ? `${character.autonomy.enabled === false ? 'Disabled' : 'Enabled'} (${character.autonomy.rules?.length ?? 0} rules)`
                : 'None'
    })));

    async function startCreate() {
        const newChar = await stack.push<CharacterFormData, CharacterFormData>({
            title: 'New Character',
            data: { id: '', name: '', labels: [], controlledByPlayer: false, vars: [], _contextPaths: [], _variableContexts: {} },
            render: renderCharacterForm,
            meta: { mode: 'create' }
        });

        if (newChar) {
            const cleanId = String(newChar.id ?? '').trim();
            if (editor.getObject('char:' + cleanId)) {
                showError('Character already exists');
                return;
            }
            const { _contextPaths, _variableContexts, _baseOID: _ignoredBaseOID, ...characterData } = newChar;
            editor.addCharacter({
                id: cleanId,
                name: characterData.name,
                labels: characterData.labels || [],
                controlledByPlayer: characterData.controlledByPlayer ?? false,
                vars: characterData.vars || [],
                autonomy: characterData.autonomy
            });
            editor.setObjectContexts('character', characterData.name, _contextPaths);
            editor.syncVariableContexts(characterData.vars.map((variable) => variable.name), _variableContexts);
            characters = editor.getCharacters();
            showSucess('Character created');
        }
    }

    async function startEdit(item: Record<string, any>) {
        const originalOid = item.oid as string;
        const original = editor.getObject(originalOid) as Character | undefined;
        if (!original) return;
        const target = $state.snapshot({ ...original, oid: originalOid }) as CharacterFormData;
        target._baseOID = originalOid;
        target._contextPaths = editor.getObjectContexts('character', target.name);
        target._variableContexts = Object.fromEntries(target.vars.map((variable) => [
            variable.name,
            editor.getVariableContexts(variable.name)
        ]));

        const updated = await stack.push<CharacterFormData, CharacterFormData>({
            title: `Edit ${target.name || target.id}`,
            data: target,
            render: renderCharacterForm,
            meta: { mode: 'edit', originalId: target.id }
        });

        if (updated) {
            const baseOid = updated._baseOID ?? originalOid;
            const previousObject = editor.getObject(originalOid) as Character | undefined;
            const { _baseOID: _ignoredBaseOID, _contextPaths, _variableContexts, oid: _ignoredOid, ...characterData } = updated;
            editor.updateObjectWithOid(baseOid, characterData);
            editor.setObjectContexts('character', characterData.name, _contextPaths, previousObject?.name ?? characterData.name);
            editor.syncVariableContexts(
                characterData.vars.map((variable) => variable.name),
                _variableContexts,
                target.vars.map((variable) => variable.name)
            );
            characters = editor.getCharacters();
            showSucess('Character updated');
        }
    }

    async function openCreateLabel() {
        const created = await stack.push<{ name: string; title: string; description: string }, { name: string; title: string; description: string }>({
            title: 'Create Label',
            data: { name: '', title: '', description: '' },
            render: renderLabelForm
        });

        if (created) {
            const cleanName = String(created.name ?? '').trim();
            if (!cleanName) {
                showError('Label name is required');
                return;
            }
            if (editor.getObject('label:' + cleanName)) {
                showError('Label ' + cleanName + ' already exists');
                return;
            }
            editor.addLabel(cleanName, { description: created.description, title: created.title });
            labelsInfo = editor.getLabels();
            showSucess('Label created');
        }
    }

    async function openAutonomy(frame: any) {
        const updated = await stack.push<any, any>({
            title: 'Configure Autonomy',
            data: frame.draft.autonomy ?? { enabled: true, rules: [] },
            render: renderAutonomyForm
        });

        if (updated) {
            frame.draft.autonomy = updated;
        }
    }

    function submitCharacterForm() {
        const frame = stack.current;
        if (!frame) return;

        const draft = frame.draft;
        const cleanId = String(draft.id ?? '').trim();
        if (!cleanId) {
            showError('Character ID is required');
            return;
        }

        const isCreate = frame.meta?.mode === 'create';
        const targetOid = isCreate ? 'char:' + cleanId : (draft._baseOID ?? 'char:' + cleanId);

        if (isCreate && editor.getObject('char:' + cleanId)) {
            showError('Character already exists');
            return;
        }
        if (!isCreate && targetOid !== 'char:' + cleanId && editor.getObject('char:' + cleanId)) {
            showError('Character already exists');
            return;
        }

        frame.resolve({
            ...draft,
            id: cleanId,
            labels: draft.labels || [],
            controlledByPlayer: draft.controlledByPlayer ?? false,
            vars: draft.vars || []
        });
    }

    function cancelCharacterForm() {
        stack.current?.cancel();
    }
</script>

{#snippet renderCharacterForm(frame: any)}
    <Form onSubmit={submitCharacterForm} onCancel={cancelCharacterForm}>
        <InputText id="charId" label="ID" bind:value={frame.draft.id} wrapDiv required autocomplete="off"/>
        <InputText id="charName" label="Name" bind:value={frame.draft.name} wrapDiv required autocomplete="off" />
        <ContextMembershipInput id="character-contexts" label="Object contexts:" contexts={editor.getContexts()} appliesTo="objects" bind:value={frame.draft._contextPaths} />
        <InputSwitch id='controlledByPlayer' label="Controlled by player?" wrapDiv bind:value={frame.draft.controlledByPlayer} />
        <InputCard id="charLabels" label="Labels" items={labelsInfo.map((label) => ({
            value: label.name,
            title: label.title ?? label.name
        }))} bind:selectedItems={frame.draft.labels} wrapDiv />
        <BaseInput id='create-label' wrapDiv>
            <button type="button" onclick={openCreateLabel}>Create Label</button>
        </BaseInput>
        <BaseInput id='edit-autonomy' wrapDiv>
            <button type="button" onclick={() => openAutonomy(frame)}>
                {frame.draft.autonomy ? 'Configure Autonomy' : 'Add Autonomy'}
            </button>
            {#if frame.draft.autonomy}
                <button type="button" onclick={() => { delete frame.draft.autonomy; }}>Remove Autonomy</button>
            {/if}
        </BaseInput>
        <ListVars {stack} bind:values={frame.draft.vars} suggestions={knowVars} contextEditor={editor} allowPaired bind:variableContextPaths={frame.draft._variableContexts}/>
    </Form>
{/snippet}

{#snippet renderLabelForm(frame: any)}
    <Form onSubmit={() => frame.resolve(frame.draft)} onCancel={() => frame.cancel()}>
        <InputText id="labelName" label="Name(id)" bind:value={frame.draft.name} wrapDiv required autocomplete="off"/>
        <InputText id="labelTitle" label="Title" bind:value={frame.draft.title} wrapDiv autocomplete="off"/>
        <InputText id="labelDesc" label="Description" bind:value={frame.draft.description} wrapDiv autocomplete="off"/>
    </Form>
{/snippet}

{#snippet renderAutonomyForm(frame: any)}
    <GetterContextProvider value={autonomyGetterContext}>
        <FormAutonomy
            bind:value={frame.draft}
            {stack}
            actions={editor.getActions()}
            onCancel={() => frame.cancel()}
            onAfterSubmit={(autonomy) => frame.resolve(autonomy)}
        />
    </GetterContextProvider>
{/snippet}

<EditorWrapper>
    <div>
        <h2>Characters</h2>
    </div>
    <ObjectTable
        bind:items={charsList}
        headers={['Id','Name', 'Labels', 'Variables', 'Autonomy']}
        ref={characters}
        onEdit={(character) => startEdit(character)}
        onDelete={(character) => {
            editor.deleteObject(character.oid as string);
            characters = editor.getCharacters();
        }}
    />
    <ButtonEditorCreate text="Add Character" onClick={startCreate}/>
</EditorWrapper>

<Popup open={stack.depth > 0} title={stack.current?.title ?? 'Character'} onClose={() => stack.reset()}> 
    <ContextHost {stack} />
</Popup>

<style>
    button {
        margin-right: 5px;
        background-color: var(--bg-button);
        color: var(--color-text);
        border: var(--border-subtle) 1px solid;
        border-radius: 4px;
        padding: 0.25rem 0.5rem;
        transition: background-color 0.2s, border-color 0.2s;
    }
    button:focus-visible {
        outline: 2px solid var(--color-accent);
        outline-offset: 2px;
    }
    button:hover {
        background-color: var(--bg-card-hover);
        border-color: var(--color-accent);
    }
</style>
