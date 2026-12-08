<script lang="ts">
    import ContextHost from '#lib/components/ContextHost.svelte';
    import { createContextStack, type ContextStack } from '#lib/shared/contextStack.svelte.js';
    import type { WorldEditor, VariableCreationTargetKind } from '#lib/shared/worldEditor.js';
    import InputVariable from '../InputVariable.svelte';

    interface Props {
        id?: string;
        value?: string;
        editor: WorldEditor;
        targetKind: VariableCreationTargetKind;
        getSuggestions?: () => string[];
        onStackReady?: (stack: ContextStack) => void;
    }

    let { id = 'variable', value = $bindable(''), editor, targetKind, getSuggestions, onStackReady }: Props = $props();
    const stack = createContextStack();
    $effect(() => onStackReady?.(stack));
</script>

<InputVariable {id} label="Variable:" bind:value {editor} {targetKind} {getSuggestions} {stack} />
<ContextHost {stack} />
