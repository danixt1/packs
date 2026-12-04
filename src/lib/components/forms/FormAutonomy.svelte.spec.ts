import { expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import FormAutonomyStackHarness from './__tests__/FormAutonomyStackHarness.svelte';

const getterContextValue = {
    allowedGetters: ['self', 'runtime', 'world'] as const,
    allowedObjects: ['autonomy', 'character', 'character/place'] as const,
    selfMetadata: 'character' as const,
    selfVars: ['health', 'energy']
};

test('shows variable suggestions in a rule condition operand', async () => {
    const screen = await render(FormAutonomyStackHarness, {
        getterContextValue: getterContextValue as any
    });

    await screen.getByRole('button', { name: 'Open autonomy' }).click();
    await screen.getByRole('button', { name: 'Add new Action' }).click();
    await screen.getByRole('button', { name: 'Add Condition' }).click();
    await screen.getByRole('button', { name: 'left' }).click();
    await screen.getByTestId('input-radio-operand-mode-getter').click();

    await screen.getByLabelText('Variable:').click();
    await expect.element(screen.getByRole('option', { name: 'health' })).toBeVisible();
});

test('shows variable suggestions in a goal condition operand', async () => {
    const screen = await render(FormAutonomyStackHarness, {
        getterContextValue: getterContextValue as any
    });

    await screen.getByRole('button', { name: 'Open autonomy' }).click();
    await screen.getByRole('button', { name: 'Add new Goal' }).click();
    await screen.getByRole('button', { name: 'Add Condition' }).first().click();
    await screen.getByRole('button', { name: 'left' }).click();
    await screen.getByTestId('input-radio-operand-mode-getter').click();

    await screen.getByLabelText('Variable:').click();
    await expect.element(screen.getByRole('option', { name: 'energy' })).toBeVisible();
});
