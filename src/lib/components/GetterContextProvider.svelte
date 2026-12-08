<script lang="ts">
    import type { Snippet } from 'svelte';
    import {
        createGetterContextReference,
        provideGetterContext,
        type GetterContextOptions
    } from '#lib/shared/getterCtx.js';

    interface Props {
        value: GetterContextOptions | undefined;
        children: Snippet;
    }

    let { value, children }: Props = $props();
    const context = createGetterContextReference(() => value);
    provideGetterContext(context);
</script>

{@render children()}
