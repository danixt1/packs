export const WORLD_EDITOR_VARIABLES_CHANGED = 'world-editor-variables-changed';

export interface WorldEditorVariablesChangedDetail {
    worldId: string;
}

export function notifyWorldEditorVariablesChanged(worldId: string) {
    if (typeof window === 'undefined') return;

    window.dispatchEvent(new CustomEvent<WorldEditorVariablesChangedDetail>(WORLD_EDITOR_VARIABLES_CHANGED, {
        detail: { worldId }
    }));
}

export function listenForWorldEditorVariablesChanged(worldId: string, callback: () => void) {
    if (typeof window === 'undefined') return () => {};

    const listener = (event: Event) => {
        const detail = (event as CustomEvent<WorldEditorVariablesChangedDetail>).detail;
        if (detail?.worldId === worldId) callback();
    };

    window.addEventListener(WORLD_EDITOR_VARIABLES_CHANGED, listener);
    return () => window.removeEventListener(WORLD_EDITOR_VARIABLES_CHANGED, listener);
}
