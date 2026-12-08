<script lang="ts">
    import { showError } from "#lib/notify.js";
    import type { VariableDeclarator } from "#lib/types/data/declarative.d.ts";
    import Form from "../Form.svelte";
    import BaseInput from "../inputs/BaseInput.svelte";
    import InputNumber from "../inputs/InputNumber.svelte";
    import InputSelect from "../inputs/InputSelect.svelte";
    import InputSwitch from "../inputs/InputSwitch.svelte";
    import InputText from "../inputs/InputText.svelte";
    import ContextMembershipInput from "../editor/ContextMembershipInput.svelte";
    import type { WorldEditor } from "#lib/shared/worldEditor.js";

    interface Props {
        onCancel?: () => void;
        onAfterSubmit?: (data:VariableDeclarator) => void;
        value?: Record<string,any>;
        /** Index of the variable being edited, or null when creating one. */
        editing?: number | null;
        /** Existing variable names to check for collisions against */
        existingNames?: string[];
        /** Automatic modify the data in some object with properties `vars`, while respecting edit/add rules.*/
        autoAttach?: Record<string,any>;
        /** Instead of making a Form pass the property who should by passed to Form*/
        writeFormPropsTo?: Record<string,any>;
        nameSuggestions?:string[];
        editor?: WorldEditor;
        contextPaths?: string[];
        allowPaired?: boolean;
        /** Prefixes rendered control IDs only; does not affect variable data or serialization. */
        idPrefix?: string;
    }
    let {
        onCancel,
        onAfterSubmit,
        value: data = $bindable({}),
        editing = null,
        existingNames,
        autoAttach,
        writeFormPropsTo = $bindable(),
        nameSuggestions,
        editor,
        contextPaths = $bindable([]),
        allowPaired = false,
        idPrefix = ''
    }: Props = $props();
    let contextSelectionTouched = $state(false);
    const inputId = (id:string) => idPrefix ? `${idPrefix}-${id}` : id;

    $effect(() => {
        const variableName = String(data.name ?? '').trim();
        if (editor && editing === null && variableName && !contextSelectionTouched) {
            contextPaths = editor.getVariableContexts(variableName);
        }
    });

    $effect(()=>{
        if(!writeFormPropsTo){
            return;
        }
        // FormVar is mounted again when switching back from the variable list.
        // Refresh the callbacks so the parent form never keeps a stale form instance.
        if(writeFormPropsTo.onSubmit !== onSubmit || writeFormPropsTo.onCancel !== onCancel){
            writeFormPropsTo = {...writeFormPropsTo,onSubmit,onCancel};
        }
    })
    $effect(()=>{
        if(data.type == 'boolean' && typeof data.value != 'boolean'){
            data.value = false;
        }
    })
    function onSubmit(){
        const trimmedName = String(data.name ?? '').trim();
        if(!trimmedName){
            showError('Variable name cannot be empty');
            return;
        }
        if(trimmedName.includes(' ')){
            showError('Variable name cannot have spaces');
            return;
        }

        if (data.mode === 'paired' && !allowPaired) {
            showError('Paired variables can only be declared on characters');
            return;
        }
		if (data.mode === 'object') delete data.mode;

        // Direct collision check if existingNames is supplied (from ContextStack)
        if (existingNames && existingNames.includes(trimmedName)) {
            showError('Already exists another variable with this name!');
            return;
        }

        if(autoAttach){
            const finalData = $state.snapshot(data);
            let attachTo = autoAttach;
            
            if(typeof editing === 'number'){
                
                for(let i = 0;i < attachTo.vars.length;i++){
                    if(attachTo.vars[i].name == finalData.name && i != editing){
                        showError('Already exist another variable with this name!');
                        return;
                    }
                }
                attachTo.vars[editing] = finalData;
            }else{
                if(!attachTo.vars){
                    attachTo.vars = [];
                }
                if(attachTo.vars.find((e:any)=>e.name === finalData.name)){
                    showError('Already exist a variable with this name');
                    return;
                }
                attachTo.vars.push(finalData);
            }
        }
        onAfterSubmit?.(data as VariableDeclarator);
    }
</script>
{#snippet inputs()}
    <div class="form-group">
        <InputText id={inputId('varName')} label="Name" bind:value={data.name} required autocomplete="off" suggestions={nameSuggestions}/>
        <InputSelect id={inputId('varType')} label="Type" items={[
            {value:'string',title:'String'},
            {value:'number',title:'Number'},
            {value:'boolean',title:'Boolean'},
        ]} bind:selected={data.type} />
        {#if allowPaired}
            <InputSelect id={inputId('varMode')} label="Storage" items={[
                {value:'object',title:'Object variable'},
                {value:'paired',title:'Paired variable'},
            ]} bind:selected={data.mode} />
        {/if}
    
        {#if data.type === 'string'}
            <InputText id={inputId('varValue')} label="Value" bind:value={data.value} autocomplete="off" />
        {:else if data.type === 'number'}
            <BaseInput id={inputId('varValues')}>
                <table>
                    <thead>
                        <tr>
                            <th>Min</th>
                            <th>Actual</th>
                            <th>Max</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr>
                            <td><InputNumber id={inputId('varMin')} bind:value={data.min} placeholder="Min(Not set)" /></td>
                            <td><InputNumber id={inputId('varValue')} bind:value={data.value} placeholder="Actual" /></td>
                            <td><InputNumber id={inputId('varMax')} bind:value={data.max} placeholder="Max(Not set)" /></td>
                        </tr>
                    </tbody>
                </table>
            </BaseInput>
        {:else if data.type === 'boolean'}
            <InputSwitch id={inputId('varValue')} label="Activate?" bind:value={data.value} />
        {/if}
        {#if editor}
            <ContextMembershipInput
                id={inputId('variable-contexts')}
                label="Variable contexts:"
                contexts={editor.getContexts()}
                appliesTo="variables"
                bind:value={contextPaths}
                onchange={() => contextSelectionTouched = true}
            />
        {/if}
    </div>
{/snippet}
{#if writeFormPropsTo}
    {@render inputs()}
{:else}
<Form onSubmit={onSubmit} onCancel={onCancel}>
    {@render inputs()}
</Form>
{/if}
