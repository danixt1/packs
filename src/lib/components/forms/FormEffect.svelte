<script lang="ts">
    import { showError } from "#lib/notify.js";
    import type { EffectFomAction } from "#lib/types/data/declarative.d.ts";
    import type { ContextFrame, ContextStack } from "#lib/shared/contextStack.svelte.js";
    import Form from "../Form.svelte";
    import FormGetter from "./FormGetter.svelte";
    import FormRandomValue from "./FormRandomValue.svelte";
    import FormValue from "./FormValue.svelte";
    import ListConditions from "../lists/ListConditions.svelte";
    import ListEffects from "../lists/ListEffects.svelte";
    import { InputNumber, InputSelect, InputSwitch, InputText } from "../inputs";
    import { validateConditionalList, type ConditionToken } from "#lib/shared/conditionalList.js";
    import { getGetterContext } from "#lib/shared/getterCtx.js";
    import GetterContextProvider from "../GetterContextProvider.svelte";
    import CopyPasteData from "./CopyPasteData.svelte";
    import InputChoice from "../inputs/InputChoice.svelte";

    type EffectType = EffectFomAction['type'];
    type PrimitiveValue = string | number | boolean;
    interface EventField {
        name: string;
        kind: 'literal' | 'getter';
        valueType: 'string' | 'number' | 'boolean';
        value: any;
    }

    interface Props {
        onCancel?: () => void;
        onAfterSubmit?: (data: EffectFomAction) => void;
        value?: EffectFomAction;
        stack: ContextStack;
    }

    let {
        onCancel,
        onAfterSubmit,
        value = $bindable<EffectFomAction>(),
        stack
    }: Props = $props();
    const getterContext = getGetterContext();

    let data = $state<Record<string, any>>({});
    let selectedType = $state<EffectType>('event');
    let targetIdMode = $state<'getter' | 'value'>('getter');
    let propLiteralValue = $state<PrimitiveValue>('');
    let randomValue = $state<{ type: 'random-interval' | 'random-value'; min?: number; max?: number; values?: (string | number)[]; tempVarName?: string }>({ type: 'random-value', values: [] });
    let eventContextFields = $state<EventField[]>([]);
    let eventDataFields = $state<EventField[]>([]);
    let eventContextTags = $state<string[]>([]);
    let lastValue: EffectFomAction | undefined;
    let hasLoadedValue = false;

    const effectOptions = [
        { title: 'Move', value: 'move' },
        { title: 'Event', value: 'event' },
        { title: 'Conditional', value: 'conditional' },
        { title: 'Set variable', value: 'setter' },
        { title: 'Start dialogue', value: 'start-dialogue' },
        { title: 'Call procedure', value: 'call-procedure' }
    ];

    const modeOptions = [
        { title: 'Set', value: 'set' },
        { title: 'Increment', value: 'increment' },
        { title: 'Decrement', value: 'decrement' },
        { title: 'Multiply', value: 'multiply' },
        { title: 'Divide', value: 'divide' }
    ];
    const selectedMode = $derived(data.mode ?? 'set');

    $effect(() => {
        if (hasLoadedValue && value === lastValue) return;
        data = $state.snapshot(value ?? { type: 'event', event: '' });
        selectedType = data.type ?? 'event';
        if (selectedType === 'conditional') {
            data.conditions ??= [];
            data.onTrue ??= [];
            data.onFalse ??= [];
        }
        targetIdMode = data.targetId && typeof data.targetId === 'object' ? 'getter' : 'value';

        const configuredValue = data.type === 'move' ? data.toId : data.value;
        const valueIsGetter = configuredValue?.type === 'getter';
        const valueIsRandom = ['random-interval', 'random-value'].includes(configuredValue?.type);
        propLiteralValue = typeof data.value === 'object' ? '' : (data.value ?? '');
        randomValue = valueIsRandom ? $state.snapshot(configuredValue) : { type: 'random-value', values: [] };
        data._valueKind = valueIsGetter ? 'getter' : valueIsRandom ? 'random' : 'literal';
        if (selectedType === 'call-procedure') {
            data.arguments ??= {};
            data._argumentKinds = Object.fromEntries(Object.entries(data.arguments).map(([key, argument]) => [key, typeof argument === 'object' ? 'getter' : 'literal']));
        }

        eventContextFields = Object.entries(data.context ?? {})
            .filter(([key]) => ['actorId', 'targetId', 'subjectId', 'placeId'].includes(key))
            .map(([name, fieldValue]) => ({ name, kind: typeof fieldValue === 'object' ? 'getter' : 'literal', valueType: 'string', value: fieldValue }));

        eventDataFields = Object.entries(data.data ?? {}).map(([name, fieldValue]) => ({
            name,
            kind: typeof fieldValue === 'object' ? 'getter' : 'literal',
            valueType: typeof fieldValue === 'number' ? 'number' : typeof fieldValue === 'boolean' ? 'boolean' : 'string',
            value: fieldValue
        }));
        
        eventContextTags = [...(data.context?.tags ?? [])];
        lastValue = value;
        hasLoadedValue = true;
    });

    function createDefaults(type: EffectType): Record<string, any> {
        switch (type) {
            case 'move': return { type, moveId: {}, toId: {} };
            case 'event': return { type, event: '' };
            case 'conditional': return { type, conditions: [], onTrue: [], onFalse: [] };
            case 'setter': return { type, var: {}, mode: 'set', value: '' };
            case 'start-dialogue': return { type, intent: '' };
            case 'call-procedure': return { type, procedure: '', arguments: {}, _argumentKinds: {}, swapSelfTarget: false };
        }
    }

    function changeType(type: EffectType) {
        if (type !== data.type) {
            data = createDefaults(type);
            targetIdMode = 'getter';
            propLiteralValue = '';
            randomValue = { type: 'random-value', values: [] };
            data._valueKind = 'literal';
        }
        selectedType = type;
    }

    function onSubmit() {
        if (!data.type) {
            showError('Select an effect type');
            return;
        }
        if (data.type === 'event' && !data.event?.trim()) {
            showError('Add an event name');
            return;
        }
        if (data.type === 'setter' && !data.var?.type) {
            showError('Select the variable to modify');
            return;
        }
        const hasDestination = typeof data.toId === 'string' ? data.toId.trim().length > 0 : data.toId?.type === 'getter';
        if (data.type === 'move' && (!data.moveId?.type || !hasDestination)) {
            showError('Select the character and destination');
            return;
        }
        if (data.type === 'start-dialogue' && !data.dialogueId?.trim() && !data.intent?.trim()) {
            showError('Add a dialogue id or intent');
            return;
        }
        if (data.type === 'call-procedure') {
            const procedure = selectedProcedure();
            if (!procedure) {
                showError('Choose an existing procedure');
                return;
            }
            for (const parameter of procedure.parameters) {
                const argument = data.arguments?.[parameter.name];
                if (argument === undefined || (typeof argument === 'object' && argument?.type !== 'getter') || (typeof argument !== 'object' && typeof argument !== parameter.type)) {
                    showError(`Configure a ${parameter.type} value for ${parameter.name}`);
                    return;
                }
            }
        }
        if (data.type === 'conditional') {
            data.conditions ??= [];
            data.onTrue ??= [];
            const conditions = validateConditionalList(data.conditions as ConditionToken[]);
            if (!conditions.valid) {
                showError(`Conditional effect conditions are invalid: ${conditions.reason ?? 'invalid expression'}`);
                return;
            }
            if (!data.onTrue.length) {
                showError('Add at least one effect to the true branch');
                return;
            }
        }
        if (data.type === 'event') {
            const contextNames = eventContextFields.map((field) => field.name);
            if (contextNames.some((name) => !name)) {
                showError('Choose a context field for every row');
                return;
            }
            if (new Set(contextNames).size !== contextNames.length) {
                showError('Each context field can only be added once');
                return;
            }
            if (eventDataFields.some((field) => !field.name.trim())) {
                showError('Add a name for every event data field');
                return;
            }
            const dataNames = eventDataFields.map((field) => field.name.trim());
            if (new Set(dataNames).size !== dataNames.length) {
                showError('Event data field names must be unique');
                return;
            }
            const context: Record<string, any> = {};
            for (const field of eventContextFields) context[field.name] = field.value;
            if (data.context?.audience) context.audience = data.context.audience;
            const tags = eventContextTags.map((tag) => tag.trim()).filter(Boolean);
            if (tags.length) context.tags = tags;
            data.context = Object.keys(context).length ? context : undefined;
            data.data = eventDataFields.reduce<Record<string, any>>((result, field) => {
                result[field.name.trim()] = field.value;
                return result;
            }, {});
            if (!eventDataFields.length) delete data.data;
        }
        const result = $state.snapshot(data) as Record<string, any>;
        delete result._valueKind;
        delete result._argumentKinds;
        value = result as EffectFomAction;
        onAfterSubmit?.(result as EffectFomAction);
    }

    async function handleStackGetter(property: string, title: string) {
        const isSetterVariable = property === 'var' && selectedType === 'setter';
        const isSetterValue = property === 'value' && selectedType === 'setter';
        const setterScopes = ['self', 'target', 'temp'] as const;
        const valueScopes = ['self', 'target', 'runtime', 'temp', 'world', 'parameter'] as const;
        const allowedScopes = getterContext?.get()?.allowedGetters ?? ['self','target','temp','runtime','world','parameter'];
        const getterOptions = isSetterVariable
            ? {
                allowedGetters: setterScopes.filter((scope) => allowedScopes.includes(scope)),
                allowedGets: ['variable']
            }
            : isSetterValue
                ? { allowedGetters: valueScopes.filter((scope) => allowedScopes.includes(scope)) }
                : undefined;
        const result = await stack.push<Record<string, any>, Record<string, any>>({
            title,
            data: data[property]?.type === 'getter' ? data[property] : {},
            meta: getterOptions,
            render: renderGetterForm
        });
        if (result) data[property] = result;
    }

    async function handleStackEventFieldGetter(field: EventField) {
        const result = await stack.push<Record<string, any>, Record<string, any>>({
            title: `Configure ${field.name || 'event'} getter`,
            data: field.value?.type === 'getter' ? field.value : {},
            render: renderGetterForm
        });
        if (result) field.value = result;
    }

    async function handleStackValue(property:string) {
        const result = await stack.push<PrimitiveValue, PrimitiveValue>({
            title: 'Configure Literal Value',
            data: typeof data[property] === 'object' ? '' : (data[property] ?? ''),
            render: renderValueForm
        });
        if (result !== null) {
            if(property == 'value'){
                propLiteralValue = result;
            }
            data[property] = result;
        }
    }

    async function handleStackRandomValue() {
        const result = await stack.push<typeof randomValue, typeof randomValue>({
            title: 'Configure Random Value',
            data: ['random-interval', 'random-value'].includes(data.value?.type) ? data.value : randomValue,
            render: renderRandomValueForm
        });
        if (result) {
            randomValue = result;
            data.value = result;
        }
    }

    function addContextField() {
        const usedFields = new Set(eventContextFields.map((field) => field.name));
        const nextField = ['actorId', 'targetId', 'subjectId', 'placeId'].find((field) => !usedFields.has(field));
        if (nextField) eventContextFields = [...eventContextFields, { name: nextField, kind: 'literal', valueType: 'string', value: '' }];
    }

    function addEventDataField() {
        eventDataFields = [...eventDataFields, { name: '', kind: 'literal', valueType: 'string', value: '' }];
    }

    function selectedProcedure() {
        return getterContext?.get()?.editor?.getProcedures(true).find(procedure => procedure.name === data.procedure);
    }

    function changeProcedure(name: string) {
        const previous = data.arguments ?? {};
        const procedure = getterContext?.get()?.editor?.getProcedures(true).find(candidate => candidate.name === name);
        data.procedure = name;
        data.arguments = Object.fromEntries((procedure?.parameters ?? []).map(parameter => [
            parameter.name,
            Object.hasOwn(previous, parameter.name) ? previous[parameter.name] : parameter.type === 'number' ? 0 : parameter.type === 'boolean' ? false : ''
        ]));
        data._argumentKinds = Object.fromEntries(Object.entries(data.arguments).map(([key, argument]) => [key, typeof argument === 'object' ? 'getter' : 'literal']));
    }

    function changeArgumentKind(parameterName: string, kind: 'literal' | 'getter') {
        const parameter = selectedProcedure()?.parameters.find(candidate => candidate.name === parameterName);
        if (!parameter) return;
        data._argumentKinds[parameterName] = kind;
        const value = data.arguments[parameterName];
        if (kind === 'getter' && (typeof value !== 'object' || value?.type !== 'getter')) data.arguments[parameterName] = {};
        if (kind === 'literal' && typeof value === 'object') data.arguments[parameterName] = parameter.type === 'number' ? 0 : parameter.type === 'boolean' ? false : '';
    }

    async function handleProcedureArgumentGetter(parameterName: string) {
        const result = await stack.push<Record<string, any>, Record<string, any>>({
            title: `Configure ${parameterName}`,
            data: data.arguments?.[parameterName]?.type === 'getter' ? data.arguments[parameterName] : {},
            render: renderGetterForm
        });
        if (result) {
            data.arguments[parameterName] = result;
            data._argumentKinds[parameterName] = 'getter';
        }
    }

    $effect(() => {
        if (selectedType === 'setter' && typeof data.value !== 'object') {
            propLiteralValue = data.value ?? '';
        }
    });
</script>

{#snippet inputs()}
    <CopyPasteData name={'effect'} onCopy={()=>data} onPaste={(e:any)=>{data = e;selectedType = e.type}} />
    <section class="effect-type-selector" aria-labelledby="effect-type-heading">
        <h2 id="effect-type-heading">Choose an effect</h2>
        <p>This choice determines which effect you are adding</p>
        <div class="effect-type-options" role="group" aria-label="Effect type">
            {#each effectOptions as option (option.value)}
                <button
                    type="button"
                    class="effect-type-button"
                    class:selected={selectedType === option.value}
                    aria-pressed={selectedType === option.value}
                    aria-label={option.title}
                    data-testid={`effect-type-${option.value}`}
                    onclick={() => changeType(option.value as EffectType)}
                >
                    <svg class="effect-type-icon" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        {#if option.value === 'move'}
                            <path d="M5 24 24 5M15 5h9v9" />
                            <circle cx="9" cy="9" r="3" />
                            <path d="M5 18v-2a4 4 0 0 1 8 0v2M19 27l2-2 2 2 2-2 2 2" />
                        {:else if option.value === 'event'}
                            <path d="m18 3-12 16h9l-1 10 12-17h-9l1-9Z" />
                        {:else if option.value === 'conditional'}
                            <path d="M7 6v7a5 5 0 0 0 5 5h8M7 13a5 5 0 0 1 5-5h8M20 5l5 5-5 5M20 18l5 5-5 5" />
                            <circle cx="7" cy="5" r="2" />
                        {:else if option.value === 'setter'}
                            <rect x="3" y="5" width="26" height="22" rx="3" />
                            <text x="16" y="20" text-anchor="middle" fill="currentColor" stroke="none" font-size="10" font-weight="700">VAR</text>
                        {:else if option.value === 'start-dialogue'}
                            <path d="M5 6h22v16H15l-7 5v-5H5z" />
                            <path d="m14 10 6 4-6 4z" fill="currentColor" stroke="none" />
                        {:else if option.value === 'call-procedure'}
                            <text x="16" y="20" text-anchor="middle" fill="currentColor" stroke="none" font-size="13" font-weight="700">ƒ()</text>
                        {/if}
                    </svg>
                    <span>{option.title}</span>
                </button>
            {/each}
        </div>
    </section>

    <section class="effect-settings" aria-label="Effect settings">
        <div class="effect-settings-heading">
            <h3>Effect settings</h3>
            <span>{effectOptions.find((option) => option.value === selectedType)?.title}</span>
        </div>
        {#if selectedType === 'move'}
            <div class="form-group">
                <button type="button" class="nested-button" data-testid="button-move-moveId" onclick={() => handleStackGetter('moveId', 'Configure Character to Move')}>{data.moveId?'from: '+ data.moveId.in + ':'+data.moveId.variable : "Add character to move"}</button>
                <InputChoice id='effect-move-toId-type'
                bind:selected={data._valueKind} label="Type:"
                items={[
                    {title:'Literal',value:'literal'},
                    {title:'Getter',value:'getter'}
                ]}/>
                {#if data._valueKind == 'getter'}
                    <button type="button" class="nested-button" onclick={()=>handleStackGetter('toId', 'Configure Destination')}>Edit destination</button>
                {:else}
                    <button type="button" class="nested-button" onclick={()=>handleStackValue('toId')}>Edit literal value</button>
                {/if}
            </div>
        {:else if selectedType === 'event'}
            <InputText id="effect-event" label="Event:" wrapDiv bind:value={data.event} autocomplete="off" />
            <InputSelect id="effect-filter" label="Emit only if:" wrapDiv bind:selected={data.emitOnlyIf} items={[
                { title: 'Always', value: '' },
                { title: 'Same place as player', value: 'inTheSamePlaceAsPlayer' },
                { title: 'Actor is player', value: 'actorIsPlayer' },
                { title: 'Target is player', value: 'targetIsPlayer' },
                { title: 'Actor is non-player', value: 'actorIsNonPlayer' },
                { title: 'Target is non-player', value: 'targetIsNonPlayer' }
            ]} />
            <section class="event-fields" aria-label="Event context">
                <div class="event-fields-heading">
                    <h4>Context</h4>
                    <button type="button" class="nested-button" onclick={addContextField} disabled={eventContextFields.length >= 4}>Add context field</button>
                </div>
                {#each eventContextFields as field, index (index)}
                    <div class="event-field-row">
                        <InputSelect id={`event-context-field-${index}`} label="Field:" bind:selected={field.name} items={[
                            { title: 'Actor ID', value: 'actorId' },
                            { title: 'Target ID', value: 'targetId' },
                            { title: 'Subject ID', value: 'subjectId' },
                            { title: 'Place ID', value: 'placeId' }
                        ]} />
                        <InputSelect id={`event-context-kind-${index}`} label="Value source:" bind:selected={field.kind} items={[
                            { title: 'Literal ID', value: 'literal' },
                            { title: 'Getter', value: 'getter' }
                        ]} />
                        {#if field.kind === 'getter'}
                            <button type="button" class="nested-button" onclick={() => handleStackEventFieldGetter(field)}>Edit getter</button>
                        {:else}
                            <InputText id={`event-context-value-${index}`} label="Value:" bind:value={field.value} autocomplete="off" />
                        {/if}
                        <button type="button" class="remove-field" aria-label={`Remove context field ${index + 1}`} onclick={() => eventContextFields = eventContextFields.filter((_, fieldIndex) => fieldIndex !== index)}>Remove</button>
                    </div>
                {/each}
                <InputSelect id="event-context-audience" label="Audience:" wrapDiv selected={data.context?.audience ?? ''} onchange={(event) => {
                    data.context ??= {};
                    data.context.audience = (event.currentTarget as HTMLSelectElement).value || undefined;
                }} items={[
                    { title: 'Not specified', value: '' },
                    { title: 'Global', value: 'global' },
                    { title: 'Actor', value: 'actor' },
                    { title: 'Target', value: 'target' },
                    { title: 'Place', value: 'place' }
                ]} />
                <div class="event-fields-heading">
                    <h4>Tags</h4>
                    <button type="button" class="nested-button" onclick={() => eventContextTags = [...eventContextTags, '']}>Add tag</button>
                </div>
                {#each eventContextTags as tag, index (index)}
                    <div class="event-field-row">
                        <InputText id={`event-context-tag-${index}`} label={`Tag ${index + 1}:`} bind:value={eventContextTags[index]} autocomplete="off" />
                        <button type="button" class="remove-field" aria-label={`Remove tag ${index + 1}`} onclick={() => eventContextTags = eventContextTags.filter((_, tagIndex) => tagIndex !== index)}>Remove</button>
                    </div>
                {/each}
            </section>
            <section class="event-fields" aria-label="Event data">
                <div class="event-fields-heading">
                    <h4>Event data</h4>
                    <button type="button" class="nested-button" onclick={addEventDataField}>Add data field</button>
                </div>
                {#each eventDataFields as field, index (index)}
                    <div class="event-field-row">
                        <InputText id={`event-data-name-${index}`} label="Name:" bind:value={field.name} autocomplete="off" />
                        <InputSelect id={`event-data-kind-${index}`} label="Value source:" bind:selected={field.kind} items={[
                            { title: 'Literal', value: 'literal' },
                            { title: 'Getter', value: 'getter' }
                        ]} />
                        {#if field.kind === 'getter'}
                            <button type="button" class="nested-button" onclick={() => handleStackEventFieldGetter(field)}>Edit getter</button>
                        {:else}
                            <InputSelect id={`event-data-type-${index}`} label="Value type:" bind:selected={field.valueType} items={[
                                { title: 'Text', value: 'string' },
                                { title: 'Number', value: 'number' },
                                { title: 'Boolean', value: 'boolean' }
                            ]} />
                            {#if field.valueType === 'number'}
                                <InputNumber id={`event-data-value-${index}`} label="Value:" bind:value={field.value} />
                            {:else if field.valueType === 'boolean'}
                                <InputSwitch id={`event-data-value-${index}`} label="Value:" bind:value={field.value} />
                            {:else}
                                <InputText id={`event-data-value-${index}`} label="Value:" bind:value={field.value} autocomplete="off" />
                            {/if}
                        {/if}
                        <button type="button" class="remove-field" aria-label={`Remove event data field ${index + 1}`} onclick={() => eventDataFields = eventDataFields.filter((_, fieldIndex) => fieldIndex !== index)}>Remove</button>
                    </div>
                {/each}
            </section>
        {:else if selectedType === 'setter'}
            <div class="form-group">
                <h3>With Variable:</h3>
                <button type="button" class="nested-button" onclick={() => handleStackGetter('var', 'Configure Variable Getter')}>Edit variable getter</button>
            </div>
            <div class="form-group">
                <div class="zone">
                    <h3>Set the Value:</h3>
                    <div class="operation-selector">
                        <span class="operation-label" id="effect-operation-heading">Operation:</span>
                        <div class="operation-options" role="group" aria-labelledby="effect-operation-heading">
                            {#each modeOptions as option (option.value)}
                                <button
                                    type="button"
                                    class="operation-button"
                                    class:selected={selectedMode === option.value}
                                    aria-pressed={selectedMode === option.value}
                                    aria-label={option.title}
                                    title={option.title}
                                    data-testid={`effect-mode-${option.value}`}
                                    onclick={() => { data.mode = option.value; }}
                                >
                                    <svg class="operation-icon" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                        {#if option.value === 'set'}
                                            <path d="M8 12h16M8 20h16" />
                                        {:else if option.value === 'increment'}
                                            <path d="M16 6v20M6 16h20" />
                                        {:else if option.value === 'decrement'}
                                            <path d="M6 16h20" />
                                        {:else if option.value === 'multiply'}
                                            <path d="M8 8l16 16M24 8 8 24" />
                                        {:else if option.value === 'divide'}
                                            <path d="M6 16h20" />
                                            <circle cx="16" cy="8" r="1.5" fill="currentColor" stroke="none" />
                                            <circle cx="16" cy="24" r="1.5" fill="currentColor" stroke="none" />
                                        {/if}
                                    </svg>
                                </button>
                            {/each}
                        </div>
                    </div>
                    <InputSelect id="effect-value-kind" label="Value source:" bind:selected={data._valueKind} items={[
                        { title: 'Literal', value: 'literal' },
                        { title: 'Random', value: 'random' },
                        { title: 'Getter', value:'getter'}
                    ]} />
                    {#if data._valueKind === 'random'}
                        <div class="form-group">
                            <button type="button" class="nested-button" onclick={handleStackRandomValue}>Edit random value</button>
                        </div>
                    {:else if data._valueKind === 'getter'}
                        <div class="form-group">
                            <button type="button" class="nested-button" onclick={() => handleStackGetter('value', 'Configure Value Getter')}>Edit value getter</button>
                        </div>
                    {:else}
                        <div class="form-group">
                            <button type="button" class="nested-button" onclick={()=>handleStackValue('value')}>Edit literal value</button>
                        </div>
                    {/if}
                </div>
            </div>
        {:else if selectedType === 'start-dialogue'}
            <InputText id="effect-dialogue-id" label="Dialogue id:" wrapDiv bind:value={data.dialogueId} autocomplete="off" />
            <InputText id="effect-intent" label="Intent:" wrapDiv bind:value={data.intent} autocomplete="off" />
            <div class="form-group">
                <button type="button" class="nested-button" onclick={() => handleStackGetter('targetId', 'Configure Target Getter')}>Edit target getter</button>
            </div>
        {:else if selectedType === 'call-procedure'}
            <InputSelect
                id="effect-procedure"
                label="Procedure:"
                selected={data.procedure ?? ''}
                onchange={(event) => changeProcedure((event.currentTarget as HTMLSelectElement).value)}
                items={[
                    { title: 'Choose a procedure', value: '' },
                    ...(getterContext?.get()?.editor?.getProcedures(true) ?? []).map(procedure => ({ title: procedure.name, value: procedure.name }))
                ]}
            />
            {#if selectedProcedure()}
                {#each selectedProcedure()?.parameters ?? [] as parameter (parameter.name)}
                    <div class="procedure-argument">
                        <h4>{parameter.name} ({parameter.type})</h4>
                        <InputSelect
                            id={`procedure-argument-source-${parameter.name}`}
                            label="Value source:"
                            selected={data._argumentKinds?.[parameter.name] ?? 'literal'}
                            onchange={(event) => changeArgumentKind(parameter.name, (event.currentTarget as HTMLSelectElement).value as 'literal' | 'getter')}
                            items={[{ title: 'Literal', value: 'literal' }, { title: 'Getter', value: 'getter' }]}
                        />
                        {#if data._argumentKinds?.[parameter.name] === 'getter'}
                            <button type="button" class="nested-button" onclick={() => handleProcedureArgumentGetter(parameter.name)}>Edit getter</button>
                        {:else if parameter.type === 'number'}
                            <InputNumber id={`procedure-argument-${parameter.name}`} label="Value:" bind:value={data.arguments[parameter.name]} />
                        {:else if parameter.type === 'boolean'}
                            <InputSwitch id={`procedure-argument-${parameter.name}`} label="Value:" bind:value={data.arguments[parameter.name]} />
                        {:else}
                            <InputText id={`procedure-argument-${parameter.name}`} label="Value:" bind:value={data.arguments[parameter.name]} />
                        {/if}
                    </div>
                {/each}
                <InputSwitch id="procedure-swap-self-target" label="Swap self and target" bind:value={data.swapSelfTarget} />
            {/if}
        {:else if selectedType === 'conditional'}
            <section class="conditional-list" aria-label="Conditions">
                <h3>Conditions</h3>
                <ListConditions bind:values={data.conditions} {stack}/>
            </section>
            <section class="conditional-list" aria-label="True effects">
                <h3>On true</h3>
                <ListEffects bind:values={data.onTrue} {stack}/>
            </section>
            <section class="conditional-list" aria-label="False effects">
                <h3>On false</h3>
                <ListEffects bind:values={data.onFalse} {stack}/>
            </section>
        {/if}
    </section>
{/snippet}

{#snippet renderGetterForm(frame: ContextFrame<Record<string, any>, Record<string, any>>)}
    {@const inheritedContext = getterContext?.get()}
    {@const getterFrameContext = inheritedContext ? { ...inheritedContext, allowedGetters: frame.meta?.allowedGetters ?? inheritedContext.allowedGetters } : undefined}
    <GetterContextProvider value={getterFrameContext}>
        <FormGetter
            allowedGetters={frame.meta?.allowedGetters}
            allowedGets={frame.meta?.allowedGets}
            stack={stack}
            frameId={frame.id}
            bind:value={frame.draft}
            onCancel={() => frame.cancel()}
            onAfterSubmit={(getter) => frame.resolve(getter)}
        />
    </GetterContextProvider>
{/snippet}

{#snippet renderValueForm(frame: ContextFrame<PrimitiveValue, PrimitiveValue>)}
    <FormValue
        bind:value={frame.draft}
        onCancel={() => frame.cancel()}
        onAfterSubmit={(next) => frame.resolve(next)}
    />
{/snippet}

{#snippet renderRandomValueForm(frame: ContextFrame<typeof randomValue, typeof randomValue>)}
    <FormRandomValue
        bind:value={frame.draft}
        onCancel={() => frame.cancel()}
        onAfterSubmit={(next) => frame.resolve(next)}
    />
{/snippet}

<Form onSubmit={onSubmit} onCancel={onCancel}>
    {@render inputs()}
</Form>

<style>
    .effect-type-selector {
        margin: 0.75rem 1rem 1rem;
        padding: 1rem;
        border: 1px solid var(--border-default);
        border-left: 3px solid var(--color-accent);
        border-radius: 8px;
        background: var(--bg-card);
    }
    .effect-type-selector h2 {
        margin: 0;
        color: var(--color-text-bright);
        font-size: 1.1rem;
    }
    .effect-type-selector p {
        margin: 0.35rem 0 0.75rem;
        color: var(--color-text);
        font-size: 0.9rem;
        line-height: 1.45;
    }
    .effect-type-options {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(112px, 1fr));
        gap: 0.5rem;
        margin-top: 0.75rem;
    }
    .effect-type-button {
        display: flex;
        min-height: 5.5rem;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.45rem;
        padding: 0.65rem 0.5rem;
        border: 1px solid var(--border-default);
        border-radius: 6px;
        color: var(--color-text);
        background: var(--bg-input);
        font: inherit;
        font-size: 0.9rem;
        font-weight: 600;
        cursor: pointer;
        transition: border-color 120ms ease, background-color 120ms ease, color 120ms ease;
    }
    .effect-type-button:hover,
    .effect-type-button.selected {
        border-color: var(--color-accent);
        color: var(--color-text-bright);
        background: var(--color-accent-bg);
    }
    .effect-type-button.selected {
        box-shadow: inset 0 0 0 1px var(--color-accent);
    }
    .effect-type-icon {
        width: 2rem;
        height: 2rem;
        color: var(--color-accent);
        flex: 0 0 auto;
    }
    .effect-type-button:focus-visible {
        outline: 2px solid var(--color-accent);
        outline-offset: 2px;
    }
    .operation-selector {
        display: grid;
        gap: 0.5rem;
        margin: 0.5rem 0;
    }
    .operation-label {
        color: var(--color-text);
        font-size: 0.9rem;
        font-weight: 600;
    }
    .operation-options {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(3.5rem, 1fr));
        gap: 0.5rem;
    }
    .operation-button {
        display: flex;
        min-height: 3.5rem;
        align-items: center;
        justify-content: center;
        padding: 0.5rem;
        border: 1px solid var(--border-default);
        border-radius: 6px;
        color: var(--color-text);
        background: var(--bg-input);
        font: inherit;
        cursor: pointer;
        transition: border-color 120ms ease, background-color 120ms ease, color 120ms ease;
    }
    .operation-button:hover,
    .operation-button.selected {
        border-color: var(--color-accent);
        color: var(--color-text-bright);
        background: var(--color-accent-bg);
    }
    .operation-button.selected {
        box-shadow: inset 0 0 0 1px var(--color-accent);
    }
    .operation-button:focus-visible {
        outline: 2px solid var(--color-accent);
        outline-offset: 2px;
    }
    .operation-icon {
        width: 2rem;
        height: 2rem;
        color: var(--color-accent);
        flex: 0 0 auto;
    }
    .effect-settings {
        margin: 0 1rem 1rem;
        padding: 0.75rem;
        border: 1px solid var(--border-default);
        border-radius: 8px;
        background: var(--bg-card);
    }
    .effect-settings-heading {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        margin-bottom: 0.25rem;
        padding: 0 0.25rem 0.65rem;
        border-bottom: 1px solid var(--border-subtle);
    }
    .effect-settings-heading h3 {
        margin: 0;
        color: var(--color-text);
        font-size: 0.95rem;
    }
    .effect-settings-heading span {
        padding: 0.2rem 0.55rem;
        border: 1px solid var(--color-accent-border);
        border-radius: 999px;
        color: var(--color-text-bright);
        background: var(--color-accent-bg);
        font-size: 0.8rem;
        font-weight: 600;
    }
    .conditional-list {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        margin: 0.75rem 0;
        padding: 0.75rem;
        border: 1px solid var(--border-default);
        border-radius: 6px;
        background: var(--bg-panel-solid);
    }
    .conditional-list h3 {
        margin: 0;
        color: var(--color-text-bright);
        font-size: 0.95rem;
    }
    .zone{
        border: 1px solid var(--border-subtle);
        border-radius: 5px;
        padding: 1px 5px 15px 5px;
    }
    .nested-button {
        width: 100%;
        margin: 0.25rem 0;
        padding: 0.5rem;
        color: var(--color-text);
        background: var(--bg-button);
        border: 1px solid var(--border-subtle);
        border-radius: 4px;
        cursor: pointer;
    }
    .nested-button:hover {
        background: var(--bg-card-hover);
        border-color: var(--color-accent);
    }
    .nested-button:disabled {
        cursor: not-allowed;
        opacity: 0.55;
    }
    .event-fields {
        display: grid;
        gap: 0.5rem;
        margin-top: 0.75rem;
        padding: 0.75rem;
        border: 1px solid var(--border-default);
        border-radius: 6px;
        background: var(--bg-panel-solid);
    }
    .event-fields-heading {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
    }
    .event-fields-heading h4 {
        margin: 0;
        color: var(--color-text-bright);
    }
    .event-field-row {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
        align-items: end;
        gap: 0.5rem;
        padding: 0.5rem;
        border: 1px solid var(--border-subtle);
        border-radius: 5px;
    }
    .remove-field {
        min-height: 2rem;
        padding: 0.35rem 0.6rem;
        color: var(--color-text);
        background: var(--bg-button);
        border: 1px solid var(--border-subtle);
        border-radius: 4px;
        cursor: pointer;
    }
    .remove-field:hover {
        border-color: var(--color-accent);
        background: var(--bg-card-hover);
    }
</style>
