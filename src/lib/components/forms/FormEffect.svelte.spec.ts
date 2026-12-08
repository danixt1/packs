import { expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import FormEffect from './FormEffect.svelte';
import FormEffectStackHarness from './__tests__/FormEffectStackHarness.svelte';
import FormGetterDomIdsHarness from './__tests__/FormGetterDomIdsHarness.svelte';
import type { EffectFomAction } from '#lib/types/data/declarative.d.ts';
import { createContextStack } from '#lib/shared/contextStack.svelte.js';
import { fillGetter } from './__tests__/testUtils';
import { WorldEditor } from '#lib/shared/worldEditor.js';
import type { World } from '#lib/types/data/declarative.d.ts';

const setterEffect: EffectFomAction = {
    type: 'setter',
    var: { type: 'getter', in: 'self-variable', variable: 'health' },
    mode: 'increment',
    value: 20
};

const moveEffect: EffectFomAction = {
    type: 'move',
    moveId: { type: 'getter', in: 'self-variable', variable: 'id' },
    toId: { type: 'getter', in: 'target:place-metadata', variable: 'id' }
};
test('add move event using literal toId',async ()=>{
    const onAfterSubmit = vi.fn();
    const screen = await render(FormEffectStackHarness, { onAfterSubmit });

    await screen.getByRole('button', { name: 'Open effect' }).click();
    await screen.getByTestId('effect-type-move').click();
    await screen.getByTestId('button-move-moveId').click();
    //Getter page
    await fillGetter(screen,'Target','Character','Variable','test');
    await screen.getByTestId('input-radio-effect-move-toId-type-literal').click();
    await screen.getByRole('button',{name:'Edit literal value'}).click();

    await screen.getByTestId('input-value-type').selectOptions('String');
    await screen.getByTestId('input-value-string').fill('test');
    await screen.getByRole('button', { name: 'Confirm' }).click();

    await screen.getByRole('button', { name: 'Confirm' }).click();
    await expect.poll(() => onAfterSubmit.mock.calls.length).toBe(1);
    expect(onAfterSubmit).toHaveBeenCalledWith({
        type:'move',
        moveId:{
            type:'getter',
            in:'target:character-variable',
            variable:'test'
        },
        toId:'test'
    })
})
test('adds an event effect from the standalone form', async () => {
    const onAfterSubmit = vi.fn();
    const screen = await render(FormEffect, { stack: createContextStack(), onAfterSubmit });

    await screen.getByTestId('input-effect-event').fill('DOOR_OPENED');
    await screen.getByRole('button', { name: 'Confirm' }).click();

    await expect.poll(() => onAfterSubmit.mock.calls.length).toBe(1);
    expect(onAfterSubmit).toHaveBeenCalledWith({
        type: 'event',
        event: 'DOOR_OPENED'
    });
});

test('renders effect choices as buttons and updates the selected effect', async () => {
    const screen = await render(FormEffect, { stack: createContextStack() });
    const effectTypes = ['move', 'event', 'conditional', 'setter', 'start-dialogue', 'call-procedure'];

    for (const type of effectTypes) {
        await expect.element(screen.getByTestId(`effect-type-${type}`)).toBeVisible();
        await expect.element(screen.getByTestId(`effect-type-${type}`)).toHaveAttribute('type', 'button');
    }

    await expect.element(screen.getByTestId('effect-type-event')).toHaveAttribute('aria-pressed', 'true');
    await screen.getByTestId('effect-type-setter').click();
    await expect.element(screen.getByTestId('effect-type-setter')).toHaveAttribute('aria-pressed', 'true');
    await expect.element(screen.getByTestId('effect-type-event')).toHaveAttribute('aria-pressed', 'false');
});

test('configures a procedure call from its declared parameters', async () => {
    const world: World = {
        name: 'Editor Test', description: '', version: [1, 0, 0],
        places: [], characters: [], items: [], actions: [], vars: [], textTemplates: [],
        procedures: [{
            name: 'applyDamage',
            parameters: [{ name: 'amount', type: 'number' }],
            effects: []
        }]
    };
    const editor = new WorldEditor(world);
    const onAfterSubmit = vi.fn();
    const screen = await render(FormEffectStackHarness, {
        props: {
            onAfterSubmit,
            getterContextValue: {
                editor,
                allowedGetters: ['self', 'target', 'runtime', 'temp', 'world'],
                allowedObjects: ['character', 'character/place', 'place', 'item', 'action'],
                selfMetadata: 'character'
            }
        }
    });

    await screen.getByRole('button', { name: 'Open effect' }).click();
    await screen.getByTestId('effect-type-call-procedure').click();
    await screen.getByTestId('input-effect-procedure').selectOptions('applyDamage');
    await expect.element(screen.getByTestId('input-procedure-argument-amount')).toBeVisible();
    await screen.getByTestId('input-procedure-argument-amount').fill('12');
    await screen.getByTestId('input-procedure-swap-self-target').click();
    await screen.getByRole('button', { name: 'Confirm' }).click();

    await expect.poll(() => onAfterSubmit.mock.calls.length).toBe(1);
    expect(onAfterSubmit).toHaveBeenCalledWith({
        type: 'call-procedure',
        procedure: 'applyDamage',
        arguments: { amount: 12 },
        swapSelfTarget: true
    });
});

test('offers procedure parameters as setter value getters inside a conditional effect', async () => {
    const world: World = {
        name: 'Editor Test', description: '', version: [1, 0, 0],
        places: [], characters: [], items: [], actions: [], vars: [], textTemplates: [],
        procedures: [{ name: 'applyDamage', parameters: [{ name: 'amount', type: 'number' }], effects: [] }]
    };
    const editor = new WorldEditor(world);
    const screen = await render(FormEffectStackHarness, {
        props: {
            initialValue: { type: 'conditional', conditions: [], onTrue: [], onFalse: [] },
            getterContextValue: {
                editor,
                allowedGetters: ['self', 'target', 'runtime', 'temp', 'world', 'parameter'],
                allowedObjects: ['character', 'character/place', 'place', 'item', 'action'],
                selfMetadata: 'character',
                parameterVars: ['amount']
            }
        }
    });

    await screen.getByRole('button', { name: 'Open effect' }).click();
    await screen.getByRole('button', { name: 'Add Effect' }).first().click();
    await screen.getByTestId('effect-type-setter').last().click();
    await screen.getByTestId('input-effect-value-kind').last().selectOptions('Getter');
    await screen.getByRole('button', { name: 'Edit value getter' }).click();
    await screen.getByTestId(/^input-.*getter-location$/).last().selectOptions('parameter');

    await expect.element(screen.getByTestId(/^input-.*getter-location$/).last()).toHaveValue('parameter');
    await expect.element(screen.getByTestId(/^input-.*getter-variable$/).last()).toBeVisible();
    await screen.getByTestId(/^input-.*getter-variable$/).last().click();
    await expect.element(screen.getByRole('option', { name: 'amount' })).toBeVisible();
});

test('edits structured event context and payload fields', async () => {
    const eventEffect: EffectFomAction = {
        type: 'event',
        event: 'CHARACTER_ATTACKED',
        context: {
            actorId: { type: 'getter', in: 'self-metadata', variable: 'id' },
            targetId: { type: 'getter', in: 'target:character-metadata', variable: 'id' },
            audience: 'place',
            tags: ['combat']
        },
        data: {
            damage: { type: 'getter', in: 'temp-variable', variable: 'damageDealt' },
            attackerName: 'Arthur'
        }
    };
    const onAfterSubmit = vi.fn();
    const screen = await render(FormEffect, { stack: createContextStack(), value: eventEffect, onAfterSubmit });

    await expect.element(screen.getByTestId('input-effect-event')).toHaveValue('CHARACTER_ATTACKED');
    await expect.element(screen.getByTestId('input-event-context-field-0')).toHaveValue('actorId');
    await expect.element(screen.getByTestId('input-event-context-field-1')).toHaveValue('targetId');
    await expect.element(screen.getByTestId('input-event-context-audience')).toHaveValue('place');
    await expect.element(screen.getByTestId('input-event-context-tag-0')).toHaveValue('combat');
    await expect.element(screen.getByTestId('input-event-data-name-0')).toHaveValue('damage');
    await expect.element(screen.getByTestId('input-event-data-name-1')).toHaveValue('attackerName');
    await expect.element(screen.getByRole('button', { name: 'Edit getter' }).first()).toBeVisible();
    await expect.element(screen.getByTestId('input-effect-event-data')).not.toBeInTheDocument();
    await screen.getByRole('button', { name: 'Confirm' }).click();

    await expect.poll(() => onAfterSubmit.mock.calls.length).toBe(1);
    expect(onAfterSubmit).toHaveBeenCalledWith(eventEffect);
});

test('adds event payload values with structured controls', async () => {
    const onAfterSubmit = vi.fn();
    const screen = await render(FormEffect, { stack: createContextStack(), onAfterSubmit });

    await screen.getByTestId('input-effect-event').fill('PLACE_DISCOVERED');
    await screen.getByRole('button', { name: 'Add data field' }).click();
    await screen.getByTestId('input-event-data-name-0').fill('discovery');
    await screen.getByTestId('input-event-data-value-0').fill('ancient ruins');
    await screen.getByRole('button', { name: 'Confirm' }).click();

    await expect.poll(() => onAfterSubmit.mock.calls.length).toBe(1);
    expect(onAfterSubmit).toHaveBeenCalledWith({
        type: 'event',
        event: 'PLACE_DISCOVERED',
        data: { discovery: 'ancient ruins' }
    });
});

test('edits a setter effect and loads its getter fields', async () => {
    const stack = createContextStack();
    const screen = await render(FormEffect, { stack, value: setterEffect });

    await expect.element(screen.getByTestId('effect-type-setter')).toHaveAttribute('aria-pressed', 'true');

    await screen.getByRole('button', { name: 'Edit variable getter' }).click();

    expect(stack.current?.title).toBe('Configure Variable Getter');
    expect(stack.current?.draft).toEqual(setterEffect.var);
});

test('renders setter operations as icon buttons and saves the selected operation', async () => {
    const onAfterSubmit = vi.fn();
    const screen = await render(FormEffect, { stack: createContextStack(), value: setterEffect, onAfterSubmit });

    for (const mode of ['set', 'increment', 'decrement', 'multiply', 'divide']) {
        await expect.element(screen.getByTestId(`effect-mode-${mode}`)).toHaveAttribute('type', 'button');
    }
    await expect.element(screen.getByTestId('effect-mode-increment')).toHaveAttribute('aria-pressed', 'true');

    await screen.getByTestId('effect-mode-decrement').click();
    await expect.element(screen.getByTestId('effect-mode-decrement')).toHaveAttribute('aria-pressed', 'true');
    await expect.element(screen.getByTestId('effect-mode-increment')).toHaveAttribute('aria-pressed', 'false');

    await screen.getByRole('button', { name: 'Confirm' }).click();
    await expect.poll(() => onAfterSubmit.mock.calls.length).toBe(1);
    expect(onAfterSubmit).toHaveBeenCalledWith({ ...setterEffect, mode: 'decrement' });
});

test('edits the literal value of a setter effect', async () => {
    const stack = createContextStack();
    const screen = await render(FormEffect, { stack, value: setterEffect });

    await screen.getByRole('button', { name: 'Edit literal value' }).click();

    expect(stack.current?.title).toBe('Configure Literal Value');
    expect(stack.current?.draft).toBe(20);
});

test('edits a getter value for a setter effect', async () => {
    const stack = createContextStack();
    const valueGetter = { type: 'getter', in: 'temp-variable', variable: 'damage' } as const;
    const screen = await render(FormEffect, { stack, value: { ...setterEffect, value: valueGetter } });

    await expect.element(screen.getByTestId('input-effect-value-kind')).toHaveValue('getter');
        await screen.getByRole('button', { name: 'Edit value getter' }).click();

    expect(stack.current?.title).toBe('Configure Value Getter');
    expect(stack.current?.draft).toEqual(valueGetter);
});

test('renders only one getter editor at a time for move effects', async () => {
    const stack = createContextStack();
    const screen = await render(FormEffect, { stack, value: moveEffect });

    await expect.element(screen.getByRole('button', { name: `from: ${moveEffect.moveId.in}:${moveEffect.moveId.variable}` })).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Edit destination' })).toBeVisible();

    await screen.getByRole('button', { name: `from: ${moveEffect.moveId.in}:${moveEffect.moveId.variable}` }).click();
    expect(stack.current?.title).toBe('Configure Character to Move');
    expect(stack.current?.draft).toEqual(moveEffect.moveId);

    stack.current?.cancel();
    await screen.getByRole('button', { name: 'Edit destination' }).click();
    expect(stack.current?.title).toBe('Configure Destination');
    expect(stack.current?.draft).toEqual(moveEffect.toId);
});

test('renders conditional lists together in the main effect form', async () => {
    const stack = createContextStack();
    const screen = await render(FormEffect, {
        stack,
        value: { type: 'conditional', conditions: [], onTrue: [], onFalse: [] }
    });

    await expect.element(screen.getByRole('region', { name: 'Conditions' })).toBeVisible();
    await expect.element(screen.getByRole('region', { name: 'True effects' })).toBeVisible();
    await expect.element(screen.getByRole('region', { name: 'False effects' })).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Add Condition' })).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Add Effect' }).first()).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Add Effect' }).last()).toBeVisible();
        expect(stack.depth).toBe(0);
});

test('offers variable quick-create from a getter nested in a conditional effect condition', async () => {
    const world: World = {
        name: 'Editor Test', description: '', version: [1, 0, 0],
        characters: [{ id: 'alice', name: 'Alice', controlledByPlayer: false, vars: [] }],
        places: [], items: [], actions: [], vars: [], textTemplates: []
    };
    const editor = new WorldEditor(world);
    const screen = await render(FormEffectStackHarness, {
        props: {
            initialValue: { type: 'conditional', conditions: [], onTrue: [], onFalse: [] },
            getterContextValue: {
                editor,
                allowedGetters: ['self', 'target', 'runtime', 'temp', 'world'],
                allowedObjects: ['character'],
                selfMetadata: 'character'
            }
        }
    });

    await screen.getByRole('button', { name: 'Open effect' }).click();
    await screen.getByRole('button', { name: 'Add Condition' }).click();
    await screen.getByRole('button', { name: 'left' }).click();
    await screen.getByTestId('input-radio-operand-mode-getter').click();
    await screen.getByTestId(/^input-.*getter-location$/).selectOptions('self');
    await screen.getByTestId(/^input-.*getter-variable$/).fill('energy');

    await expect.element(screen.getByTestId(/^variable-warning-.*getter-variable$/)).toBeVisible();
    await expect.element(screen.getByTestId(/^create-variable-.*getter-variable$/)).toBeVisible();
});

test('namespaces DOM IDs for simultaneously mounted getter frames without changing getter data', async () => {
    const screen = await render(FormGetterDomIdsHarness);
    await screen.getByRole('button', { name: 'Open first getter' }).click();
    await screen.getByRole('button', { name: 'Open second getter' }).click();

    const expectedIds = [
        'frame_1-getter-location', 'frame_1-getter-get', 'frame_1-getter-variable', 'frame_1-getter-fallback',
        'frame_2-getter-location', 'frame_2-getter-get', 'frame_2-getter-variable', 'frame_2-getter-fallback'
    ];
    for (const id of expectedIds) {
        await expect.element(screen.getByTestId(`input-${id}`)).toBeInTheDocument();
    }
    for (const id of ['getter-location', 'getter-get', 'getter-variable', 'getter-fallback']) {
        await expect.element(screen.getByTestId(`input-${id}`)).not.toBeInTheDocument();
    }

    const allIds = Array.from(screen.container.querySelectorAll('[id]'), (element) => element.id);
    expect(allIds).toHaveLength(new Set(allIds).size);
});

for(const effectName of ['Move','Event','Conditional','Set variable','Start dialogue','Call procedure']){
    test(`fail on not passed data on ${effectName}`,async ()=>{
        const onAfterSubmit = vi.fn();
        const screen = await render(FormEffect, {stack: createContextStack(), onAfterSubmit});
        const effectType = effectName === 'Set variable' ? 'setter' : effectName.toLowerCase().replaceAll(' ', '-');
        await screen.getByTestId(`effect-type-${effectType}`).click();
        await screen.getByRole('button', { name: 'Confirm' }).click();
        await expect.poll(() => onAfterSubmit.mock.calls.length).toBe(0);
    })

}
