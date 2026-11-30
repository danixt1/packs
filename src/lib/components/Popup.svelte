<script lang="ts">
    import { setCurrentWindowToScroll } from "$lib/shared/pageFocused";
    import type { Snippet } from "svelte";

    interface Props{
        title:string;
        open: boolean;
        onClose?: () => void;
        children: Snippet;
    }
    let { title, onClose, open, children }: Props = $props();
    let popupPage:HTMLElement|undefined = $state();
    function dismiss() {
        onClose?.();
    }
    $effect(()=>{
        if(open && popupPage){
            setCurrentWindowToScroll(popupPage);
        }
    })
    let isSmarthphone = (()=>typeof navigator.maxTouchPoints === 'number' ? navigator.maxTouchPoints > 0 : false)()
</script>
<svelte:window onkeydown={(event) => { if (open && event.key === 'Escape') dismiss(); }} />

{#if open}
    <div class="popup-backdrop" role="presentation" onclick={(event) => {if(isSmarthphone)return; if (event.target === event.currentTarget) dismiss(); }}>
        <dialog open class="popup" aria-labelledby="object-editor-title" bind:this={popupPage}>
            <h2 id="object-editor-title">{title ?? 'Create Object'}</h2>
            <div class="popup-content">
                {@render children()}
            </div>
        </dialog>
    </div>
{/if}
<style>
    .popup-backdrop {
        position: fixed;
        inset: 0;
        z-index: 1100;
        display: grid;
        place-items: center;
        padding: 1rem;
        background: rgba(0, 0, 0, 0.78);
    }
    .popup {
        z-index: 100;
        padding: 0;
        box-sizing: border-box;
        border: 1px solid var(--border-default);
        border-radius: 8px;
        background: var(--bg-panel-solid);
        color: var(--color-text);
        box-shadow: 0 1rem 2.5rem rgba(0, 0, 0, 0.6);
        overflow: auto;
    }
    .popup-content {
        min-height: 0;
    }
    @media screen and (max-width:732px){
        .popup{
            width: calc(99% - 2px);
            height: 100%;
            display: flex;
            flex-direction: column;
            overflow: hidden;
        }
        .popup-content {
            display: flex;
            flex: 1;
            flex-direction: column;
        }
    }
    @media screen and (min-width:733px) and (max-height:560px){
        .popup{
            width: min(45rem, calc(100% - 2px));
            height: 90%;
            display: flex;
            flex-direction: column;
            overflow: hidden;
        }
        .popup-content {
            display: flex;
            flex: 1;
            flex-direction: column;
        }
    }
    @media screen and (min-width:733px) and (min-height:561px){
        .popup{
            width: 45rem;
            max-height: 90dvh;
        }
    }
    h2 {
        margin: 0;
        padding: 0.85rem 1rem;
        border-bottom: 1px solid var(--border-default);
        background: var(--bg-card);
        color: var(--color-text-bright);
        font-size: 1rem;
        font-weight: 600;
    }
</style>
