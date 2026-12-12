/**
 * Built-in action icons referenced as `def:<name>` in `ActionDisplayInfo.icon`.
 * The renderer maps each value to its bundled glyph (see `components/ActionIcon.svelte`).
 */
export const ACTION_ICON_PRESETS = [
    { title: 'Move', value: 'def:move' },
    { title: 'Talk', value: 'def:talk' },
    { title: 'Sleep', value: 'def:sleep' },
    { title: 'Magnifier', value: 'def:magnifier' },
    { title: 'Medieval attack', value: 'def:medieval-attack' }
] as const;

export type ActionIconPreset = (typeof ACTION_ICON_PRESETS)[number]['value'];

export const ACTION_ICON_PRESET_VALUES: ReadonlySet<string> = new Set(ACTION_ICON_PRESETS.map((preset) => preset.value));
