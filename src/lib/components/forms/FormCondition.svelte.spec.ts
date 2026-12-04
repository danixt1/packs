import { expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import FormConditionStackHarness from './__tests__/FormConditionStackHarness.svelte';

test('keeps a literal number 0 operand set through the stack in a relational condition', async () => {
    const onAfterSubmit = vi.fn();
    const screen = await render(FormConditionStackHarness, { onAfterSubmit });

    await screen.getByRole('button', { name: 'Open condition' }).click();

    await screen.getByRole('button', { name: 'left' }).click();
    await screen.getByTestId('input-radio-operand-mode-value').click();
    await screen.getByTestId('input-value-type').selectOptions('Number');
    await screen.getByTestId('input-value-number').fill('0');
    await screen.getByRole('button', { name: 'Confirm' }).click();
    await expect.element(screen.getByRole('button', { name: '0', exact: true })).toBeVisible();

    await screen.getByRole('button', { name: 'right' }).click();
    await screen.getByTestId('input-radio-operand-mode-value').click();
    await screen.getByTestId('input-value-type').selectOptions('Number');
    await screen.getByTestId('input-value-number').fill('0');
    await screen.getByRole('button', { name: 'Confirm' }).click();

    await screen.getByRole('button', { name: 'Confirm' }).click();

    await expect.poll(() => onAfterSubmit.mock.calls.length).toBe(1);
    expect(onAfterSubmit.mock.calls[0][0]).toMatchObject({
        type: 'condition-relational',
        operator: '==',
        left: 0,
        right: 0
    });
});
