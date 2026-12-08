import { expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import InputCard from './InputCard.svelte';
import InputNumber from './InputNumber.svelte';
import InputSelect from './InputSelect.svelte';
import InputSwitch from './InputSwitch.svelte';
import InputText from './InputText.svelte';
import InputTextArea from './InputTextArea.svelte';
import InputMultipleItems from './InputMultipleItems.svelte';
import InputVariable from './InputVariable.svelte';
import InputVariableStackHarness from './__tests__/InputVariableStackHarness.svelte';
import { createContextStack } from '#lib/shared/contextStack.svelte.js';
import { WorldEditor } from '#lib/shared/worldEditor.js';
import { notifyWorldEditorVariablesChanged } from '#lib/shared/worldEditorVariableEvents.js';

test('uses the input id to generate a test id and wraps its label', async () => {
    const screen = await render(InputText, {
        id: 'name',
        label: 'Name',
        value: ''
    });

    await expect.element(screen.getByTestId('input-name')).toHaveAttribute('id', 'name');
    await expect.element(screen.getByRole('textbox', { name: 'Name' })).toBeVisible();
});

test('generates test ids for the other input controls', async () => {
    const textArea = await render(InputTextArea, {
        id: 'description',
        label: 'Description',
        value: ''
    });
    await expect.element(textArea.getByTestId('input-description')).toBeVisible();

    const number = await render(InputNumber, {
        id: 'amount',
        label: 'Amount',
        value: 0
    });
    await expect.element(number.getByTestId('input-amount')).toBeVisible();

    const select = await render(InputSelect, {
        id: 'type',
        label: 'Type',
        items: [{ value: 'text', title: 'Text' }],
        selected: 'text'
    });
    await expect.element(select.getByTestId('input-type')).toBeVisible();
    await expect.element(select.getByRole('combobox', { name: 'Type' })).toBeVisible();

    const toggle = await render(InputSwitch, {
        id: 'enabled',
        label: 'Enabled',
        value: false
    });
    await expect.element(toggle.getByTestId('input-enabled')).toBeVisible();
    await expect.element(toggle.getByRole('switch', { name: 'Enabled' })).toBeVisible();
});

test('renders InputMultipleItems search with an accessible label and search placeholder', async () => {
    const screen = await render(InputMultipleItems, {
        id: 'contexts',
        items: [{ name: 'combat', title: 'Combat' }],
        value: [],
        label: 'Search contexts',
        placeholder: 'Search contexts...'
    });

    const search = screen.getByTestId('input-contexts-search');
    await expect.element(search).toHaveAttribute('type', 'search');
    await expect.element(search).toHaveAttribute('placeholder', 'Search contexts...');
    await expect.element(search).toHaveAttribute('aria-label', 'Search contexts');
});

test('generates a test id for card inputs and wraps each option label', async () => {
    const screen = await render(InputCard, {
        id: 'labels',
        label: 'Labels',
        items: [{ value: 'important', title: 'Important' }],
        selectedItems: []
    });

    await expect.element(screen.getByTestId('input-labels')).toBeVisible();
    await expect.element(screen.getByRole('checkbox', { name: 'Important' })).toBeInTheDocument();
});

test('shows the quick-create warning and button for an unresolved persistent variable', async () => {
    const editor = new WorldEditor({
        name: 'Test', description: '', version: [1, 0, 0],
        characters: [{ id: 'alice', name: 'Alice', controlledByPlayer: false, vars: [] }],
        places: [], items: [], actions: [], vars: [], textTemplates: []
    });
    const screen = await render(InputVariable, {
        id: 'variable-name', label: 'Variable:', value: 'energy',
        editor, targetKind: 'character', stack: createContextStack()
    });

    await expect.element(screen.getByTestId('variable-warning-variable-name')).toBeVisible();
    await expect.element(screen.getByTestId('create-variable-variable-name')).toHaveAttribute('type', 'button');
    await expect.element(screen.getByRole('textbox', { name: 'Variable:' })).toHaveValue('energy');
});

test('does not show quick-create for an empty target scope', async () => {
    const editor = new WorldEditor({
        name: 'Test', description: '', version: [1, 0, 0],
        characters: [], places: [], items: [], actions: [], vars: [], textTemplates: []
    });
    const screen = await render(InputVariable, {
        id: 'variable-name-empty', label: 'Variable:', value: 'energy',
        editor, targetKind: 'character', stack: createContextStack()
    });

    await expect.element(screen.getByTestId('variable-warning-variable-name-empty')).toBeVisible();
    await expect.element(screen.getByTestId('create-variable-variable-name-empty')).not.toBeInTheDocument();
});

test('opens a FormVar child frame and commits the variable to selected objects', async () => {
    const editor = new WorldEditor({
        name: 'Test', description: '', version: [1, 0, 0],
        characters: [
            { id: 'alice', name: 'Alice', controlledByPlayer: false, vars: [] },
            { id: 'bob', name: 'Bob', controlledByPlayer: false, vars: [] }
        ],
        places: [], items: [], actions: [], vars: [], textTemplates: []
    }, 'test-world');
    let stack: ReturnType<typeof createContextStack> | undefined;
    const screen = await render(InputVariableStackHarness, {
        props: {
            id: 'quick-variable', value: 'energy',
            editor, targetKind: 'character', onStackReady: (value) => stack = value
        }
    });

    await screen.getByTestId('create-variable-quick-variable').click();
    expect(stack?.depth).toBe(1);
    expect(stack?.current?.title).toBe('Create energy');
    await expect.element(screen.getByTestId('input-frame_1-varName')).toHaveValue('energy');

    const targetChecks = screen.getByRole('checkbox', { name: 'Alice (alice)' });
    await targetChecks.click();
    await expect.element(targetChecks).toBeChecked();
    await screen.getByTestId('input-frame_1-varValue').fill('5');
    await screen.getByRole('button', { name: 'Confirm' }).click();
    expect(stack?.depth).toBe(0);
    await expect.poll(() => editor.getCharacters(true).find(character => character.id === 'alice')?.vars).toEqual([
        expect.objectContaining({ name: 'energy', type: 'string', value: '5' })
    ]);
    expect(editor.getCharacters(true).find(character => character.id === 'bob')?.vars).toEqual([]);
    expect(stack?.depth).toBe(0);
    await expect.element(screen.getByTestId('variable-warning-quick-variable')).not.toBeInTheDocument();
});

test('canceling the quick-create child frame leaves all object declarations unchanged', async () => {
    const editor = new WorldEditor({
        name: 'Test', description: '', version: [1, 0, 0],
        characters: [{ id: 'alice', name: 'Alice', controlledByPlayer: false, vars: [] }],
        places: [], items: [], actions: [], vars: [], textTemplates: []
    });
    let stack: ReturnType<typeof createContextStack> | undefined;
    const screen = await render(InputVariableStackHarness, {
        props: {
            id: 'cancel-variable', value: 'energy',
            editor, targetKind: 'character', onStackReady: (value) => stack = value
        }
    });

    await screen.getByTestId('create-variable-cancel-variable').click();
    await screen.getByRole('button', { name: 'Cancel' }).click();

    expect(editor.getCharacters(true)[0].vars).toEqual([]);
    expect(stack?.depth).toBe(0);
});

test('quick-create refreshes variable suggestions after an editor change event', async () => {
    const editor = new WorldEditor({
        name: 'Test', description: '', version: [1, 0, 0],
        characters: [{ id: 'alice', name: 'Alice', controlledByPlayer: false, vars: [] }],
        places: [], items: [], actions: [], vars: [], textTemplates: []
    }, 'test-world');
    let stack: ReturnType<typeof createContextStack> | undefined;
    const screen = await render(InputVariableStackHarness, {
        props: {
            id: 'refresh-variable', value: 'energy',
            editor, targetKind: 'character',
            getSuggestions: () => editor.getVarsNameFrom('character'),
            onStackReady: (value) => stack = value
        }
    });

    await screen.getByTestId('create-variable-refresh-variable').click();
    await screen.getByRole('checkbox', { name: 'Alice (alice)' }).click();
    await screen.getByTestId('input-frame_1-varValue').fill('5');
    await screen.getByRole('button', { name: 'Confirm' }).click();
    notifyWorldEditorVariablesChanged('test-world');

    // InputText switches to a combobox when suggestions are available; use the stable input ID.
    await screen.getByTestId('input-refresh-variable').click();
    await expect.element(screen.getByRole('option', { name: 'energy' })).toBeVisible();
});

test('quick-create limits candidates to the active editor contexts', async () => {
    const editor = new WorldEditor({
        name: 'Test', description: '', version: [1, 0, 0],
        characters: [
            { id: 'alice', name: 'Alice', controlledByPlayer: false, vars: [] },
            { id: 'bob', name: 'Bob', controlledByPlayer: false, vars: [] }
        ],
        places: [], items: [], actions: [], vars: [], textTemplates: [],
        editor: { ctxs: [{
            name: 'party', description: '', parent: null,
            objectsInCtx: { character: ['Alice'] }, varsAllowed: []
        }] }
    });
    editor.setCurrentContexts(editor.getContexts());
    const screen = await render(InputVariableStackHarness, {
        props: {
            id: 'context-variable', value: 'energy',
            editor, targetKind: 'character'
        }
    });

    await screen.getByTestId('create-variable-context-variable').click();
    await expect.element(screen.getByRole('checkbox', { name: 'Alice (alice)' })).toBeVisible();
    await expect.element(screen.getByRole('checkbox', { name: 'Bob (bob)' })).not.toBeInTheDocument();
});
