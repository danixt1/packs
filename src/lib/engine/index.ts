import type {
	ActionOption,
	ActiveDialogue,
	DialogueView,
	DisplayAttribute,
	Engine,
	GameCommand,
	GameView,
	ResolveContext,
	RuntimeEvent,
	RuntimeItem,
	RuntimeState,
	RuntimeTarget,
	RunningAction,
	VarDisplayView,
	WorldIndexes,
	RuntimeCharacter,
	BaseDisplay,
	ValidationConcernLevel,
	ValidationIssue,
	WorldValidationResult
} from './types';
import { runAutonomy } from './autonomy';
import { resolveGetter } from './getters';
import type { BaseVariableDisplay, Character, PlaceToShowInUI, VariableDeclarator, World } from '#lib/types/data/declarative.d.ts';

const clone = <T>(value: T): T => structuredClone(value);
const isGetter = (value: unknown): value is { type: 'getter'; in: string; variable: string; fallback?: string | number | boolean } =>
	typeof value === 'object' && value !== null && (value as { type?: string }).type === 'getter';

const optionSeparator = '|';

function getCharacterRuntime(character:Character,placeByCharacter:Map<string,string>):RuntimeCharacter{
	const displayAttributes:DisplayAttribute[] = [];
	const displayInfoCard:VarDisplayView[] = [];
	const displayBar:VarDisplayView[] = [];

	return {
			id: character.id,
			name: character.name,
			labels: [...(character.labels ?? [])],
			vars: clone(character.vars ?? []),
			displayAttributes,
			displayBar,
			displayInfoCard,
			controlledByPlayer: Boolean(character.controlledByPlayer),
			playableStatus: character.playableStatus,
			placeId: placeByCharacter.get(character.id) ?? '',
			autonomy: clone(character.autonomy ?? null),
			autonomyMemory: clone(character.autonomy?.memory ?? []),
			autonomyState: {
				lastDecisionTime: 0,
				cycle: 0,
				cooldowns: {}
			}
		}
}

export function createRuntimeState(world: World): RuntimeState {
	const placeByCharacter = new Map<string, string>();
	for (const place of world.places ?? []) {
		for (const characterId of place.charactersId ?? []) placeByCharacter.set(characterId, place.id);
	}

	return {
		time: 0,
		world: clone(world.vars ?? []),
		places: (world.places ?? []).map((place: any) => ({
			id: place.id,
			name: place.name,
			description: place.description,
			connectedPlaces: [...(place.connectedPlaces ?? [])],
			vars: clone(place.vars ?? []),
			charactersId: [...(place.charactersId ?? [])]
		})),
		characters: (world.characters ?? []).map((e)=>getCharacterRuntime(e,placeByCharacter)),
		pairedVars: {},
		items: (world.items ?? []).map((item: any) => ({
			id: item.id,
			name: item.name,
			description: item.description,
			vars: clone(item.vars ?? []),
			location: item.location ? clone(item.location) : { type: 'nowhere' }
		})),
		runningActions: [],
		eventQueue: [],
		log: [],
		nextSequence: 1,
		debug: []
	};
}

export function buildIndexes(world: any, state: RuntimeState): WorldIndexes {
	const places = new Map(state.places.map((place) => [place.id, place]));
	const characters = new Map(state.characters.map((character) => [character.id, character]));
	const items = new Map(state.items.map((item) => [item.id, item]));
	const itemsByPlace = new Map<string, RuntimeItem[]>();
	const itemsByCharacter = new Map<string, RuntimeItem[]>();

	for (const item of state.items) {
		if (item.location.type === 'place') {
			itemsByPlace.set(item.location.id, [...(itemsByPlace.get(item.location.id) ?? []), item]);
		}
		if (item.location.type === 'character') {
			itemsByCharacter.set(item.location.id, [...(itemsByCharacter.get(item.location.id) ?? []), item]);
		}
	}

	const actions = new Map<string, any>();
	for (const action of world.actions ?? []) {
		actions.set(action.name, action);
	}

	const dialogues = new Map<string, any>();
	const dialoguesByIntent = new Map<string, any[]>();
	for (const dialogue of world.dialogues ?? []) {
		dialogues.set(dialogue.id, dialogue);
		dialoguesByIntent.set(dialogue.intent, [...(dialoguesByIntent.get(dialogue.intent) ?? []), dialogue]);
	}

	const templatesByEvent = new Map<string, any[]>();
	for (const template of world.textTemplates ?? []) {
		for (const role of Object.values(template.match?.roles ?? {}) as any[]) {
			templatesByEvent.set(role.event, [...(templatesByEvent.get(role.event) ?? []), template]);
		}
	}

	return { places, characters, items, itemsByPlace, itemsByCharacter, actions, dialogues, dialoguesByIntent, templatesByEvent };
}

function getSelf(state: RuntimeState, context: ResolveContext) {
	if (!context.self) return undefined;
	if (typeof context.self === 'string') return state.characters.find((character) => character.id === context.self);
	return context.self;
}


function compare(left: any, operator: string, right: any) {
	if (operator === '==') return left === right;
	if (operator === '!=') return left !== right;
	if (operator === '>') return Number(left) > Number(right);
	if (operator === '<') return Number(left) < Number(right);
	return false;
}

function evaluateConditionToken(state: RuntimeState, token: any, context: ResolveContext) {
	if (token.type === 'condition-relational') {
		const left = resolveGetter(state, token.left, context);
		const right = resolveGetter(state, token.right, context);
		return left.ok && right.ok ? compare(left.value, token.operator, right.value) : false;
	}
	if (token.type === 'condition-exists') return resolveGetter(state, token.variableToCheck, context).ok;
	if (token.type === 'condition-is-valid') {
		const resolved = resolveGetter(state, token.variableToCheck, context);
		return resolved.ok && Boolean(resolved.value);
	}
	return false;
}

export function evaluateConditions(state: RuntimeState, conditions: any[] = [], context: ResolveContext = {}) {
	if (!conditions.length) return true;
	const precedence: Record<string, number> = { OR: 1, AND: 2, NOT: 3 };
	const output: any[] = [];
	const operators: string[] = [];

	for (const token of conditions) {
		if (typeof token === 'string') {
			if (token === '(') operators.push(token);
			else if (token === ')') {
				while (operators.length && operators.at(-1) !== '(') output.push(operators.pop());
				operators.pop();
			} else {
				while (operators.length && operators.at(-1) !== '(' && precedence[operators.at(-1) ?? ''] >= precedence[token]) {
					output.push(operators.pop());
				}
				operators.push(token);
			}
		} else {
			output.push(token);
		}
	}
	while (operators.length) output.push(operators.pop());

	const stack: boolean[] = [];
	for (const token of output) {
		if (typeof token === 'string') {
			if (token === 'NOT') stack.push(!Boolean(stack.pop()));
			if (token === 'AND') stack.push(Boolean(stack.pop()) && Boolean(stack.pop()));
			if (token === 'OR') stack.push(Boolean(stack.pop()) || Boolean(stack.pop()));
		} else {
			stack.push(evaluateConditionToken(state, token, context));
		}
	}
	return Boolean(stack.pop());
}

function writeVariable(state: RuntimeState, variableGetter: any, value: any, mode: string, context: ResolveContext, rng = Math.random) {
	const resolved = resolveGetter(state, variableGetter, context);
	if (!resolved.ok || !resolved.variable) {
		state.debug.push(`Cannot write ${variableGetter?.in}:${variableGetter?.variable}`);
		return false;
	}
	let putInVar = resolved.variable;
	let incoming = value;
	if (typeof value === 'object' && value?.type === 'random-interval') {
		incoming = Math.floor(rng() * (value.max - value.min + 1)) + value.min;
		if (value.tempVarName && context.temp) context.temp[value.tempVarName] = incoming;
	}
	if (typeof value === 'object' && value?.type === 'random-value') {
		incoming = value.values[Math.floor(rng() * value.values.length)];
		if (value.tempVarName && context.temp) context.temp[value.tempVarName] = incoming;
	}
	if (isGetter(incoming)) incoming = resolveGetter(state, incoming, context).value;

	const current = resolved.value;
	let nextValue: string | number | boolean = current ?? putInVar.value;
	if (mode === 'set') nextValue = incoming;
	if (mode === 'increment') nextValue = Number(current) + Number(incoming);
	if (mode === 'decrement') nextValue = Number(current) - Number(incoming);
	if (mode === 'multiply') nextValue = Number(current) * Number(incoming);
	if (mode === 'divide') nextValue = Number(current) / Number(incoming);
	if (putInVar.type === 'number') {
		if (putInVar.min !== undefined) nextValue = Math.max(putInVar.min, Number(nextValue));
		if (putInVar.max !== undefined) nextValue = Math.min(putInVar.max, Number(nextValue));
	}
	if (resolved.pairedTarget) {
		state.pairedVars ??= {};
		state.pairedVars[resolved.pairedTarget.pairKey][resolved.pairedTarget.variableName] = nextValue;
	} else {
		putInVar.value = nextValue;
	}
	if(resolved.path?.startsWith('temp-variable:')){
		if(context.temp){
			context.temp[putInVar.name] = putInVar.value;
			return true;
		}
		state.debug.push(`Cannot write temp ${variableGetter?.in}:${variableGetter?.variable}`);
		return false;
	}
	return true;
}

export function collectTargets(world: any, state: RuntimeState, action: any, actorId: string) {
	if (!evaluateConditions(state, action.activationConditions ?? [], { self: actorId })) return [];
	const targets: RuntimeTarget[] = [];
	const seen = new Set<string>();
	const add = (target: RuntimeTarget) => {
		const key = `${target.type}:${target.id}`;
		if (!seen.has(key)) {
			seen.add(key);
			targets.push(target);
		}
	};

	for (const collector of action.targets ?? []) {
		if (collector.target === 'self') add({ type: 'self', id: actorId });
		if (collector.target === 'connectedPlaces') {
			const fromPlaceId = resolveGetter(state, collector.fromPlaceId, { self: actorId }).value as string;
			const place = state.places.find((candidate) => candidate.id === fromPlaceId);
			for (const id of place?.connectedPlaces ?? []) add({ type: 'place', id });
		}
		if (collector.target === 'character') {
			for (const character of state.characters) {
				const target = { type: 'character', id: character.id } as const;
				if (evaluateConditions(state, collector.collectIf ?? [], { self: actorId, target })) add(target);
			}
		}
		if (collector.target === 'place') {
			for (const place of state.places) {
				const target = { type: 'place', id: place.id } as const;
				if (evaluateConditions(state, collector.collectIf ?? [], { self: actorId, target })) add(target);
			}
		}
		if (collector.target === 'item') {
			for (const item of state.items) {
				const target = { type: 'item', id: item.id } as const;
				if (evaluateConditions(state, collector.collectIf ?? [], { self: actorId, target })) add(target);
			}
		}
	}
	return targets;
}

function renderTemplateText(state: RuntimeState, template: string, context: ResolveContext) {
	return template.replace(/([^\\]|^)(\$([^$]+)[^\\]\$)/g, (_,_a, path: string) => {
		path = path.substring(1,path.length - 1);
		const lastColon = path.lastIndexOf(':');
		const variable = path.slice(lastColon + 1);
		const source = path.slice(0, lastColon);
		const normalizedGetter = { type: 'getter', in: source, variable };
		const resolved = resolveGetter(state, normalizedGetter, context);
		return resolved.ok ? _a + String(resolved.value) : _a;
	}).replaceAll('\\$','$');
}

/**
 * Resolves `display.icon`, which can be a literal string or a self getter.
 * Empty or non-text results are treated as "no icon".
 */
function resolveActionIcon(state: RuntimeState, icon: unknown, context: ResolveContext): string | null {
	if (icon === undefined || icon === null) return null;
	const resolved = resolveGetter(state, icon, context);
	if (!resolved.ok || typeof resolved.value !== 'string') return null;
	const trimmed = resolved.value.trim();
	return trimmed ? trimmed : null;
}

export function buildActionOptions(world: any, state: RuntimeState, actorId: string, audience: 'player' | 'autonomous' = 'player') {
	const options: ActionOption[] = [];

	for (const action of world.actions ?? []) {
		const availableTo = action.availableTo ?? ['player'];
		if (!availableTo.includes(audience)) continue;
		if (audience === 'player' && !action.display) continue;

		const activationPassed = evaluateConditions(state, action.activationConditions ?? [], { self: actorId });
		if (!activationPassed && !action.attributes?.includes('showAsLockedInUI')) continue;
		const targets = activationPassed ? collectTargets(world, state, action, actorId) : [];
		if (!targets.length && !action.targets?.some((collector: any) => collector.target === 'self')) {
			if (!action.attributes?.includes('showAsLockedInUI')) continue;
		}

		const buildMode = action.buildMode ?? 'oneActionPerTarget';
		const groups =
			buildMode === 'oneActionPerTarget'
				? targets.map((target) => [target])
				: buildMode === 'oneActionPerTargetType'
					? Object.values(Object.groupBy(targets, (target) => target.type))
					: [targets];

		for (const group of groups as RuntimeTarget[][]) {
			if (!group?.length) continue;
			const context = { self: actorId, target: group[0] };
			const suffix = group.map((target) => `${target.type}:${target.id}`).join(',');
			options.push({
				id: [actorId, action.name, buildMode, suffix].join(optionSeparator),
				name: renderTemplateText(state, action.display?.name ?? action.name, context),
				description: renderTemplateText(state, action.display?.description ?? action.description ?? '', context),
				icon: resolveActionIcon(state, action.display?.icon, context),
				locked: !activationPassed,
				actionName: action.name,
				actorId,
				targets: group,
				executionTime: action.executionTime ?? 0,
				buildMode,
				availableTo: audience
			});
		}
	}

	if (audience === 'player' && options.length == 0) {
		options.push({
			id: [actorId, '__wait', 'oneActionPerTarget', 'self:' + actorId].join(optionSeparator),
			name: 'Wait',
			description: 'Wait for a few minutes.',
			locked: false,
			actionName: '__wait',
			actorId,
			targets: [{ type: 'self', id: actorId }],
			executionTime: 10,
			buildMode: 'oneActionPerTarget',
			availableTo: 'player'
		});
	}

	return options;
}

function actionDeclaration(world: any, name: string) {
	if (name === '__wait') {
		return { name: '__wait', executionTime: 10, targets: [{ type: 'collector', target: 'self' }], onActivate: [], onComplete: [], activationConditions: [] };
	}
	return (world.actions ?? []).find((action: any) => action.name === name);
}

function emitEvent(state: RuntimeState, event: string, context: RuntimeEvent['context'], data: RuntimeEvent['data'], actionInstanceId?: string) {
	state.eventQueue.push({
	id: String(state.nextSequence),
	time: state.time,
	sequence: state.nextSequence++,
	event,
	context,
	data,
	actionInstanceId
	});
}

function emitEventFromEffect(state: RuntimeState, effect: any, context: ResolveContext, actionInstanceId?: string) {
	const resolveField = (value: any) => {
		const resolved = resolveGetter(state, value, context);
		return resolved.ok ? resolved.value : undefined;
	};
	const eventContext: RuntimeEvent['context'] = {};
	for (const key of ['actorId', 'targetId', 'subjectId', 'placeId'] as const) {
		const value = resolveField(effect.context?.[key]);
		if (value !== undefined) eventContext[key] = String(value);
	}
	eventContext.audience = effect.context?.audience;
	eventContext.tags = [...(effect.context?.tags ?? [])];

	const player = state.characters.find((character) => character.controlledByPlayer);
	if (effect.emitOnlyIf === 'actorIsPlayer' && eventContext.actorId !== player?.id) return;
	if (effect.emitOnlyIf === 'targetIsPlayer' && eventContext.targetId !== player?.id) return;
	if (effect.emitOnlyIf === 'actorIsNonPlayer' && eventContext.actorId === player?.id) return;
	if (effect.emitOnlyIf === 'targetIsNonPlayer' && eventContext.targetId === player?.id) return;
	if (effect.emitOnlyIf === 'inTheSamePlaceAsPlayer' && eventContext.placeId !== player?.placeId) return;

	const data: RuntimeEvent['data'] = {};
	for (const [key, value] of Object.entries(effect.data ?? {})) {
		const resolved = resolveField(value);
		if (resolved !== undefined) data[key] = resolved;
	}
	emitEvent(state,effect.event,eventContext,data,actionInstanceId)
}

function moveCharacter(state: RuntimeState, characterId: string, placeId: string) {
	const character = state.characters.find((candidate) => candidate.id === characterId);
	const nextPlace = state.places.find((candidate) => candidate.id === placeId);
	if (!character || !nextPlace) return false;
	const currentPlace = state.places.find((candidate) => candidate.id === character.placeId);
	if (currentPlace) currentPlace.charactersId = currentPlace.charactersId.filter((id) => id !== characterId);
	if (!nextPlace.charactersId.includes(characterId)) nextPlace.charactersId.push(characterId);
	character.placeId = placeId;
	return true;
}

function dialogueMatches(state: RuntimeState, dialogue: any, selfId: string, targetId: string) {
	const target = state.characters.find((character) => character.id === targetId);
	const self = state.characters.find((character) => character.id === selfId);
	if (!target || !self) return false;
	const match = dialogue.match ?? {};
	const hasAny = (labels?: string[], entity = target) => !labels?.length || labels.some((label) => entity.labels.includes(label));
	const hasAll = (labels?: string[], entity = target) => !labels?.length || labels.every((label) => entity.labels.includes(label));
	const hasNone = (labels?: string[], entity = target) => !labels?.length || labels.every((label) => !entity.labels.includes(label));
	return (
		(!match.targetCharacterIds?.length || match.targetCharacterIds.includes(targetId)) &&
		hasAny(match.targetLabelsAny) &&
		hasAll(match.targetLabelsAll) &&
		hasNone(match.targetLabelsNone) &&
		hasAny(match.selfLabelsAny, self) &&
		hasAll(match.selfLabelsAll, self) &&
		hasNone(match.selfLabelsNone, self) &&
		evaluateConditions(state, match.conditions ?? [], { self: selfId, target: { type: 'character', id: targetId } })
	);
}

function startDialogue(world: any, state: RuntimeState, effect: any, context: ResolveContext) {
	const self = getSelf(state, context);
	const targetId = resolveGetter(state, effect.targetId ?? { type: 'getter', in: 'target:character-metadata', variable: 'id' }, context).value as string;
	if (!self || !targetId) return;
	const candidates = effect.dialogueId
		? (world.dialogues ?? []).filter((dialogue: any) => dialogue.id === effect.dialogueId)
		: (world.dialogues ?? []).filter((dialogue: any) => dialogue.intent === effect.intent);
	const dialogue = candidates
		.filter((candidate: any) => dialogueMatches(state, candidate, self.id, targetId))
		.sort((a: any, b: any) => (b.priority ?? 0) - (a.priority ?? 0))[0];
	if (!dialogue) return;
	state.activeDialogue = { id: `${dialogue.id}:${self.id}:${targetId}`, dialogueId: dialogue.id, selfId: self.id, targetId, nodeId: dialogue.startsAt };
	const node = dialogue.nodes.find((candidate: any) => candidate.id === dialogue.startsAt);
	if (node?.onEnter?.length) executeEffects(world, state, node.onEnter, { self: self.id, target: { type: 'character', id: targetId }, temp: {} });
}

function executeEffects(world: any, state: RuntimeState, effects: any[] = [], context: ResolveContext, actionInstanceId?: string, procedureStack: string[] = []) {
	for (const effect of effects) {
		if (effect.type === 'setter') writeVariable(state, effect.var, effect.value, effect.mode, context);
		if (effect.type === 'move') {
			const characterId = resolveGetter(state, effect.moveId, context).value;
			const placeId = resolveGetter(state, effect.toId, context).value;
			if (characterId && placeId) moveCharacter(state, String(characterId), String(placeId));
		}
		if (effect.type === 'event') emitEventFromEffect(state, effect, context, actionInstanceId);
		if (effect.type === 'conditional') executeEffects(world, state, evaluateConditions(state, effect.conditions ?? [], context) ? effect.onTrue ?? [] : effect.onFalse ?? [], context, actionInstanceId, procedureStack);
		if (effect.type === 'start-dialogue') startDialogue(world, state, effect, context);
		if (effect.type === 'call-procedure') {
			const procedure = (world.procedures ?? []).find((candidate: any) => candidate.name === effect.procedure);
			if (!procedure) {
				state.debug.push(`Cannot call missing procedure: ${effect.procedure}`);
				continue;
			}
			if (procedureStack.includes(procedure.name)) {
				state.debug.push(`Recursive procedure call prevented: ${[...procedureStack, procedure.name].join(' -> ')}`);
				continue;
			}
			const parameters: Record<string, string | number | boolean> = {};
			let invalidArguments = false;
			for (const parameter of procedure.parameters ?? []) {
				const resolved = resolveGetter(state, effect.arguments?.[parameter.name], context);
				if (!resolved.ok || resolved.value === undefined) {
					state.debug.push(`Cannot resolve argument ${parameter.name} for procedure ${procedure.name}`);
					invalidArguments = true;
					break;
				}
				if (typeof resolved.value !== parameter.type) {
					state.debug.push(`Argument ${parameter.name} for procedure ${procedure.name} must be ${parameter.type}`);
					invalidArguments = true;
					break;
				}
				parameters[parameter.name] = resolved.value;
			}
			if (invalidArguments) continue;
			let procedureContext: ResolveContext = { ...context, temp: {}, parameters };
			if (effect.swapSelfTarget) {
				const currentSelf = typeof context.self === 'string' ? context.self : context.self?.id;
				const currentTarget = context.target;
				if (currentSelf && currentTarget && (currentTarget.type === 'character' || currentTarget.type === 'self')) {
					procedureContext = { ...procedureContext, self: currentTarget.id, target: { type: 'character', id: currentSelf } };
				} else {
					state.debug.push(`Cannot swap self and target for procedure ${procedure.name}: target is not a character`);
					continue;
				}
			}
			executeEffects(world, state, procedure.effects ?? [], procedureContext, actionInstanceId, [...procedureStack, procedure.name]);
		}
	}
}

function effectTargetPasses(option: ActionOption) {
	return option.targets.length ? option.targets : [{ type: 'self', id: option.actorId } as RuntimeTarget];
}

function runLifecycle(
	world: any,
	state: RuntimeState,
	option: ActionOption,
	lifecycle: 'onActivate' | 'onComplete' | 'onInterrupt',
	actionRuntime?: Partial<RunningAction> & { executionTime?: number }
) {
	const declaration = actionDeclaration(world, option.actionName);
	for (const target of effectTargetPasses(option)) {
		executeEffects(
			world,
			state,
			declaration?.[lifecycle] ?? [],
			{
				self: option.actorId,
				target,
				temp: {},
				actionRuntime: {
					actionName: actionRuntime?.actionName,
					executionTime: actionRuntime?.option?.executionTime ?? actionRuntime?.executionTime,
					isFromPlayer: actionRuntime?.option?.availableTo === 'player',
					categories: actionRuntime?.categories
				}
			},
			actionRuntime?.id
		);
	}
}

function actionRuntimeMetadata(action: Partial<RunningAction> & { executionTime?: number }) {
	return {
		actionName: action.actionName,
		executionTime: action.option?.executionTime ?? action.executionTime,
		isFromPlayer: action.option?.availableTo === 'player',
		categories: action.categories
	};
}

function maybeInterrupt(world: any, state: RuntimeState, interrupting: RunningAction) {
	let interruptingCancelled = false;
	const interruptingDeclaration = actionDeclaration(world, interrupting.actionName);
	for (const running of [...state.runningActions]) {
		if (running.id === interrupting.id || running.cancelled || !running.attributes.includes('interruptible')) continue;

		const selfConditions = interruptingDeclaration?.interruption?.interruptSelfConditions;
		if (selfConditions?.length) {
			const shouldInterruptSelf = evaluateConditions(state, selfConditions, {
				self: interrupting.actorId,
				actionRuntime: actionRuntimeMetadata(running)
			});
			if (shouldInterruptSelf) {
				interrupting.cancelled = true;
				interruptingCancelled = true;
				break;
			}
		}

		const declaration = actionDeclaration(world, running.actionName);
		const targetConditions = declaration?.interruption?.interruptTargetConditions;
		if (targetConditions?.length) {
			const pass = evaluateConditions(state, targetConditions, {
				self: running.actorId,
				actionRuntime: actionRuntimeMetadata(interrupting)
			});
			if (!pass) continue;
		}
		runLifecycle(world, state, running.option, 'onInterrupt', interrupting);
		running.cancelled = true;
	}
	state.runningActions = state.runningActions.filter((action) => !action.cancelled);
	return interruptingCancelled;
}

function startAction(world: any, state: RuntimeState, option: ActionOption) {
	if (option.locked) return;
	const declaration = actionDeclaration(world, option.actionName);
	const existing = state.runningActions.find((action) => action.actorId === option.actorId);
	if (existing) return;
	const running: RunningAction = {
		id: `${option.id}${optionSeparator}${state.nextSequence}`,
		option,
		actionName: option.actionName,
		actorId: option.actorId,
		startedAt: state.time,
		completeAt: state.time + option.executionTime,
		categories: [...(declaration?.categories ?? [])],
		attributes: [...(declaration?.attributes ?? [])]
	};
	runLifecycle(world, state, option, 'onActivate', running);
	const interruptedSelf = maybeInterrupt(world, state, running);
	if (interruptedSelf) return;
	if (option.executionTime <= 0) {
		runLifecycle(world, state, option, 'onComplete', running);
		maybeInterrupt(world, state, running);
	} else {
		state.runningActions.push(running);
	}
}

function completeDueActions(world: any, state: RuntimeState) {
	for (const running of [...state.runningActions].sort((a, b) => a.completeAt - b.completeAt)) {
		if (running.completeAt <= state.time && !running.cancelled) {
			runLifecycle(world, state, running.option, 'onComplete', running);
			running.cancelled = true;
			maybeInterrupt(world, state, running);
		}
	}
	state.runningActions = state.runningActions.filter((action) => !action.cancelled);
}

function eventPassesFilter(state: RuntimeState, event: RuntimeEvent, filter: string) {
	const player = state.characters.find((character) => character.controlledByPlayer);
	if (!player) return false;
	if (filter === 'FROM_THE_PLAYER') return event.context.actorId === player.id;
	if (filter === 'TARGETS_PLAYER') return event.context.targetId === player.id || event.context.subjectId === player.id;
	if (filter === 'FROM_NON_PLAYER') return event.context.actorId !== player.id;
	if (filter === 'TARGETS_NON_PLAYER') return event.context.targetId !== player.id;
	if (filter === 'IN_PLAYER_PLACE') return event.context.placeId === player.placeId;
	return true;
}

function roleMatches(state: RuntimeState, event: RuntimeEvent, role: any) {
	return event.event === role.event
	 && (role.filters ?? []).every((filter: string) => (eventPassesFilter(state, event, filter))) && 
	 evaluateConditions(state, role.conditions ?? [], {
		event,
	 });
}

function relationMatches(selected: Record<string, RuntimeEvent>, roleName: string, role: any, event: RuntimeEvent) {
	for (const [field, contextKey] of [
		['sameActorAs', 'actorId'],
		['sameTargetAs', 'targetId'],
		['sameSubjectAs', 'subjectId'],
		['samePlaceAs', 'placeId']
	] as const) {
		const other = selected[role[field]];
		if (role[field] && other?.context[contextKey] !== event.context[contextKey]) return false;
	}
	return Boolean(roleName);
}

function renderLogLine(template: string, selected: Record<string, RuntimeEvent>) {
	return template.replace(/\$([^/]+)\/([^$]+)\$/g, (_, roleName: string, field: string) => {
		const event = selected[roleName];
		return String(event?.data[field] ?? event?.context[field as keyof RuntimeEvent['context']] ?? '');
	});
}

function findTemplateMatches(state: RuntimeState, template: any, templateIndex: number) {
	const roles = template.match?.roles ?? {};
	const primaryRoleName = template.match?.primaryRole;
	const primaryRole = roles[primaryRoleName];
	if (!primaryRoleName || !primaryRole) return [];

	const events = state.eventQueue.filter((candidate) => !candidate.consumed).sort((a, b) => a.sequence - b.sequence);
	const otherRoles = Object.entries(roles).filter(([roleName]) => roleName !== primaryRoleName) as [string, any][];
	const matches: { template: any; selected: Record<string, RuntimeEvent>; earliestSequence: number; templateIndex: number }[] = [];

	for (const event of events) {
		if (!roleMatches(state, event, primaryRole)) continue;
		const selected: Record<string, RuntimeEvent> = { [primaryRoleName]: event };
		let valid = true;

		for (const [roleName, role] of otherRoles) {
			const selectedIds = new Set(Object.values(selected).map((selectedEvent) => selectedEvent.id));
			const candidate = events.find(
				(other) => !selectedIds.has(other.id) && roleMatches(state, other, role) && relationMatches(selected, roleName, role, other)
			);
			if (!candidate) {
				valid = false;
				break;
			}
			selected[roleName] = candidate;
		}

		if (valid) {
			matches.push({
				template,
				selected,
				earliestSequence: Math.min(...Object.values(selected).map((selectedEvent) => selectedEvent.sequence)),
				templateIndex
			});
		}
	}

	return matches;
}

export function renderEvents(world: any, state: RuntimeState) {
	const templates = [...(world.textTemplates ?? [])].sort((a: any, b: any) => (b.priority ?? 0) - (a.priority ?? 0));
	while (state.eventQueue.some((candidate) => !candidate.consumed)) {
		const matches = templates.flatMap((template: any, templateIndex: number) => findTemplateMatches(state, template, templateIndex));
		const selectedMatch = matches.sort((a, b) => {
			const sequenceDiff = a.earliestSequence - b.earliestSequence;
			if (sequenceDiff) return sequenceDiff;
			const priorityDiff = (b.template.priority ?? 0) - (a.template.priority ?? 0);
			if (priorityDiff) return priorityDiff;
			const roleCountDiff = Object.keys(b.selected).length - Object.keys(a.selected).length;
			if (roleCountDiff) return roleCountDiff;
			return a.templateIndex - b.templateIndex;
		})[0];

		if (selectedMatch) {
			let renderedText = renderLogLine(selectedMatch.template.template, selectedMatch.selected);
			if(renderedText){
				state.log.push(renderedText);
			}
			for (const consumed of Object.values(selectedMatch.selected)) consumed.consumed = true;
		} else {
			const event = state.eventQueue.filter((candidate) => !candidate.consumed).sort((a, b) => a.sequence - b.sequence)[0];
			state.log.push(`[${event.event}]`);
			event.consumed = true;
		}
	}
}

export function getDialogueView(world: any, state: RuntimeState): DialogueView | undefined {
	type ChoiceWithIndex = {choice:any,index:number};
	const active = state.activeDialogue;
	if (!active) return undefined;
	const dialogue = (world.dialogues ?? []).find((candidate: any) => candidate.id === active.dialogueId);
	const node = dialogue?.nodes.find((candidate: any) => candidate.id === active.nodeId);
	if (!dialogue || !node) return undefined;
	const target = state.characters.find((character) => character.id === active.targetId);
	const self = state.characters.find((character) => character.id === active.selfId);
	const speaker = node.speaker === 'self' ? self?.name : node.speaker === 'target' ? target?.name : 'Narrator';
	const ctx = { self: active.selfId, target: { type: 'character', id: active.targetId } as RuntimeTarget }
	// `index` is the position in `node.choices`, so hidden choices do not shift the numbers.
	const choices = (node.choices ?? [])
		.map((choice: any, index: number) => ({ choice, index }))
		.filter(({ choice }: ChoiceWithIndex) => evaluateConditions(state, choice.conditions ?? [], ctx))
		.map(({ choice, index }: ChoiceWithIndex) => ({ index, text: choice.text }));
	return { id: active.id, speaker: speaker ?? 'Narrator', text: renderTemplateText(state,node.text,ctx), choices };
}

function chooseDialogue(world: any, state: RuntimeState, choiceIndex: number) {
	const active = state.activeDialogue;
	if (!active) return;
	const dialogue = (world.dialogues ?? []).find((candidate: any) => candidate.id === active.dialogueId);
	const node = dialogue?.nodes.find((candidate: any) => candidate.id === active.nodeId);
	const choice = node?.choices?.[choiceIndex];
	if (!dialogue || !node || !choice) return;
	const context = { self: active.selfId, target: { type: 'character', id: active.targetId } as RuntimeTarget, temp: {} };
	if (!evaluateConditions(state, choice.conditions ?? [], context)) return;
	executeEffects(world, state, choice.effects ?? [], context);
	if (choice.endDialogue) state.activeDialogue = undefined;
	else if (choice.nextNodeId) {
		state.activeDialogue = { ...active, nodeId: choice.nextNodeId };
		const nextNode = dialogue.nodes.find((candidate: any) => candidate.id === choice.nextNodeId);
		if (nextNode?.onEnter?.length) executeEffects(world, state, nextNode.onEnter, context);
	}
}

function simulate(world: any, state: RuntimeState, minutes: number) {
	const endTime = state.time + Math.max(0, minutes);
	if (minutes === 0) {
		runAutonomy(world, state, { evaluateConditions, buildActionOptions, startAction });
		completeDueActions(world, state);
		renderEvents(world, state);
		return;
	}
	while (state.time < endTime) {
		runAutonomy(world, state, { evaluateConditions, buildActionOptions, startAction });
		const nextDue = Math.min(endTime, ...state.runningActions.map((action) => action.completeAt).filter((time) => time > state.time));
		state.time = Number.isFinite(nextDue) ? nextDue : endTime;
		completeDueActions(world, state);
	}
	renderEvents(world, state);
}

function playerId(state: RuntimeState) {
	return state.characters.find((character) => character.controlledByPlayer)?.id ?? state.characters[0]?.id;
}

export function updateCharacterDisplay(world:World,state:RuntimeState,chars:RuntimeCharacter[]){
	const defValues = new Map(world.displays?.map(e =>[e.varName,e]) || []);
	function buildBaseDisplay(b:BaseVariableDisplay,v:any):BaseDisplay{
		return {
			icon: b.isValueIconPath ? v : b.icon,
			iconFallback: b.icon || null,
			value: b.isValueIconPath ? null : v
		}
	}
	function createVarDisplayView(b:BaseVariableDisplay,v:any,declarator:VariableDeclarator):VarDisplayView{
		return {
			...buildBaseDisplay(b,v),
			altText:b.altText || null,
			priority:b.priority || 10,
			title:b.title || null,
			min:declarator.type == 'number' ? declarator.min || undefined : undefined,
			max:declarator.type == 'number' ? declarator.max || undefined : undefined
		}
	}
	return chars.map(char => {
		const displayInfoCard: VarDisplayView[] = [];
		const displayAttributes: DisplayAttribute[] = [];
		const displayBar:VarDisplayView[] = [];
		
		const vars = world.characters.find((c)=>c.id == char.id)?.vars || [];
		const displayIn:Record<PlaceToShowInUI,(b:BaseVariableDisplay,d:any,va:VariableDeclarator)=>void> = {
			attribute(e,v){
				displayAttributes.push({
					...buildBaseDisplay(e,v),
					altText: e.altText || null,
					title:e.title || null
				})
			},
			statusBar(b,v,va){
				displayBar.push(createVarDisplayView(b,v,va))
			},
			statusCard(b,v,va){
				displayInfoCard.push(createVarDisplayView(b,v,va))
			}
		};
		for(const v of vars){
			const display = v.display === undefined ? defValues.get(v.name) : v.display;
			if(!display){
				continue;
			}
			const context: ResolveContext = { self: char };
			const resolvedValue = resolveGetter(state,{type:'getter',in:'self-variable',variable:v.name},context);
			if(!resolvedValue.ok || resolvedValue.value === undefined){
				continue;
			}
			displayIn[display.showIn](display,resolvedValue.value,v);
		}
		return {
			...char,
			displayInfoCard,
			displayAttributes,
			displayBar
		};
	});
}

export function getGameView(world: any, state: RuntimeState): GameView {
	const id = playerId(state);
	const player = state.characters.find((character) => character.id === id) ?? state.characters[0];
	const currentPlace = state.places.find((place) => place.id === player.placeId) ?? state.places[0];
	
	return {
		time: state.time,
		playerId: id,
		currentPlace,
		visibleCharacters: updateCharacterDisplay(world,state,state.characters.filter((character) => character.placeId === currentPlace.id)),
		items: state.items.filter((item) => item.location.type === 'place' && item.location.id === currentPlace.id),
		availableActions: buildActionOptions(world, state, id, 'player'),
		activeDialogue: getDialogueView(world, state),
		log: [...state.log]
	};
}

export function validateWorld(world: any): WorldValidationResult {
	const issues: ValidationIssue[] = [];
	const addIssue = (code: string, level: ValidationIssue['level'], message: string, path?: string) => {
		issues.push({ code, level, message, ...(path ? { path } : {}) });
	};
	if (!world || typeof world !== 'object' || Array.isArray(world)) {
		const counts: WorldValidationResult['counts'] = { critical: 1, average: 0, low: 0, none: 0 };
		return {
			concernLevel: 'critical',
			canStart: false,
			issues: [{ code: 'WORLD_INVALID_DATA', level: 'critical', message: 'World data must be an object', path: 'world' }],
			counts
		};
	}
	const placesList = Array.isArray(world.places) ? world.places : [];
	const charactersList = Array.isArray(world.characters) ? world.characters : [];
	const actionsList = Array.isArray(world.actions) ? world.actions : [];
	const proceduresList = Array.isArray(world.procedures) ? world.procedures : [];
	const itemsList = Array.isArray(world.items) ? world.items : [];
	const places = new Set<string>();
	const characters = new Set<string>();
	const actions = new Set<string>();
	const procedures = new Set<string>();
	const controlledCharacters = charactersList.filter((character: any) => character.controlledByPlayer);
	if (!placesList.length) addIssue('WORLD_NO_PLACES', 'critical', 'World has no places', 'places');
	if (!charactersList.length) addIssue('WORLD_NO_CHARACTERS', 'critical', 'World has no characters', 'characters');
	if (!controlledCharacters.length) addIssue('WORLD_NO_CONTROLLED_PLAYER', 'critical', 'World has no controlled player character', 'characters');
	const placeCharacterIds = new Set(placesList.flatMap((place: any) => place?.charactersId ?? []));
	const playerCharacter = controlledCharacters[0];
	if (playerCharacter && !placeCharacterIds.has(playerCharacter.id)) {
		addIssue('PLAYER_NO_PLACE', 'critical', `Player character ${playerCharacter.id} is not assigned to a place`, `characters[${charactersList.indexOf(playerCharacter)}]`);
	}
	if (controlledCharacters.length > 1) {
		addIssue('MULTIPLE_CONTROLLED_PLAYERS', 'average', `World has ${controlledCharacters.length} controlled player characters; runtime uses the first one`, 'characters');
	}

	for (const [index, place] of placesList.entries()) {
		if (!place || typeof place !== 'object') continue;
		if (places.has(place.id)) addIssue('PLACE_DUPLICATE_ID', 'average', `Duplicate place id: ${place.id}`, `places[${index}].id`);
		places.add(place.id);
	}
	for (const [index, character] of charactersList.entries()) {
		if (!character || typeof character !== 'object') continue;
		if (characters.has(character.id)) addIssue('CHARACTER_DUPLICATE_ID', 'average', `Duplicate character id: ${character.id}`, `characters[${index}].id`);
		characters.add(character.id);
	}
	const hasPairedVariables = charactersList.some((character: any) =>
		(character.vars ?? []).some((variable: any) => variable.mode === 'paired')
	);
	for (const [ownerType, owners] of [
		['world', [world]],
		['place', placesList],
		['item', itemsList]
	] as [string, any[]][]) {
		for (const owner of owners) {
			for (const variable of owner.vars ?? []) {
				if (variable.mode === 'paired') addIssue('PAIRED_VARIABLE_UNSUPPORTED_OWNER', 'average', `Paired variable ${variable.name} is only supported on characters (found on ${ownerType})`);
			}
		}
	}
	if (hasPairedVariables) {
		for (const [index, character] of charactersList.entries()) {
			if (!/^[a-zA-Z0-9]+$/.test(character.id)) addIssue('PAIRED_VARIABLE_INVALID_CHARACTER_ID', 'average', `Character id ${character.id} must contain only letters and numbers when paired variables are used`, `characters[${index}].id`);
		}
	}
	for (const [index, action] of actionsList.entries()) {
		if (actions.has(action.name)) addIssue('ACTION_DUPLICATE_NAME', 'average', `Duplicate action name: ${action.name}`, `actions[${index}].name`);
		actions.add(action.name);
	}
	for (const [index, procedure] of proceduresList.entries()) {
		if (procedures.has(procedure.name)) addIssue('PROCEDURE_DUPLICATE_NAME', 'average', `Duplicate procedure name: ${procedure.name}`, `procedures[${index}].name`);
		procedures.add(procedure.name);
		const parameters = new Set<string>();
		for (const [parameterIndex, parameter] of (procedure.parameters ?? []).entries()) {
			if (!/^[a-zA-Z0-9]+$/.test(parameter.name)) addIssue('PROCEDURE_PARAMETER_INVALID_NAME', 'average', `Invalid parameter name ${parameter.name} in procedure ${procedure.name}`, `procedures[${index}].parameters[${parameterIndex}].name`);
			if (!['number', 'string', 'boolean'].includes(parameter.type)) addIssue('PROCEDURE_PARAMETER_INVALID_TYPE', 'average', `Invalid parameter type for ${parameter.name} in procedure ${procedure.name}`, `procedures[${index}].parameters[${parameterIndex}].type`);
			if (parameters.has(parameter.name)) addIssue('PROCEDURE_PARAMETER_DUPLICATE_NAME', 'average', `Duplicate parameter ${parameter.name} in procedure ${procedure.name}`, `procedures[${index}].parameters[${parameterIndex}].name`);
			parameters.add(parameter.name);
		}
		const checkParameterGetters = (value: any) => {
			if (!value || typeof value !== 'object') return;
			if (value.type === 'getter' && value.in === 'parameter-variable' && !parameters.has(value.variable)) {
				addIssue('PROCEDURE_PARAMETER_UNDECLARED_READ', 'average', `Procedure ${procedure.name} reads undeclared parameter: ${value.variable}`, `procedures[${index}].effects`);
			}
			Object.values(value).forEach(checkParameterGetters);
		};
		checkParameterGetters(procedure.effects);
	}
	const procedureByName = new Map(proceduresList.map((procedure: any) => [procedure.name, procedure]));
	const findProcedureCalls = (effects: any[]): any[] => {
		return (effects ?? []).flatMap((effect: any) => effect.type === 'conditional'
			? [...findProcedureCalls(effect.onTrue), ...findProcedureCalls(effect.onFalse)]
			: effect.type === 'call-procedure' ? [effect] : []);
	};
	const checkProcedureCalls = (effects: any[], origin: string) => {
		for (const effect of effects ?? []) {
			if (effect.type === 'conditional') {
				checkProcedureCalls(effect.onTrue ?? [], origin);
				checkProcedureCalls(effect.onFalse ?? [], origin);
				continue;
			}
			if (effect.type !== 'call-procedure') continue;
			const declaration = procedureByName.get(effect.procedure) as any;
			if (!declaration) {
				addIssue('PROCEDURE_MISSING', 'average', `${origin} calls missing procedure: ${effect.procedure}`);
				continue;
			}
			const expected = new Set((declaration.parameters ?? []).map((parameter: any) => parameter.name));
			const actual = Object.keys(effect.arguments ?? {});
			if (actual.length !== expected.size || actual.some(name => !expected.has(name))) {
				addIssue('PROCEDURE_ARGUMENTS_INVALID', 'average', `${origin} has invalid arguments for procedure ${effect.procedure}`);
			}
			for (const parameter of declaration.parameters ?? []) {
				const argument = effect.arguments?.[parameter.name];
				if (argument === undefined || (!isGetter(argument) && typeof argument !== parameter.type)) {
					addIssue('PROCEDURE_ARGUMENT_TYPE_INVALID', 'average', `${origin} argument ${parameter.name} for procedure ${effect.procedure} must be ${parameter.type}`);
				}
			}
		}
	};
	for (const action of actionsList) {
		checkProcedureCalls([...(action.onActivate ?? []), ...(action.onComplete ?? []), ...(action.onInterrupt ?? [])], `Action ${action.name}`);
	}
	for (const dialogue of world.dialogues ?? []) {
		for (const node of dialogue.nodes ?? []) {
			checkProcedureCalls([...(node.onEnter ?? []), ...(node.choices ?? []).flatMap((choice: any) => choice.effects ?? [])], `Dialogue ${dialogue.id}`);
		}
	}
	for (const procedure of proceduresList) {
		checkProcedureCalls(procedure.effects ?? [], `Procedure ${procedure.name}`);
	}
	const visitProcedure = (name: string, path: string[], visited: Set<string>) => {
		if (path.includes(name)) {
			addIssue('PROCEDURE_RECURSIVE_CALL', 'average', `Recursive procedure call: ${[...path, name].join(' -> ')}`);
			return;
		}
		if (visited.has(name)) return;
		visited.add(name);
		const declaration = procedureByName.get(name) as any;
		if (!declaration) return;
		for (const call of findProcedureCalls(declaration.effects)) visitProcedure(call.procedure, [...path, name], visited);
	};
	const visitedProcedures = new Set<string>();
	for (const procedure of proceduresList) visitProcedure(procedure.name, [], visitedProcedures);
	for (const [placeIndex, place] of placesList.entries()) {
		for (const id of place.charactersId ?? []) if (!characters.has(id)) addIssue('PLACE_CHARACTER_MISSING', 'low', `Place ${place.id} references missing character ${id}`, `places[${placeIndex}].charactersId`);
		for (const id of place.connectedPlaces ?? []) if (!places.has(id)) addIssue('PLACE_CONNECTION_MISSING', 'low', `Place ${place.id} references missing connected place ${id}`, `places[${placeIndex}].connectedPlaces`);
	}
	for (const dialogue of world.dialogues ?? []) {
		const nodes = new Set((dialogue.nodes ?? []).map((node: any) => node.id));
		if (!nodes.has(dialogue.startsAt)) addIssue('DIALOGUE_START_NODE_MISSING', 'low', `Dialogue ${dialogue.id} starts at missing node ${dialogue.startsAt}`);
		for (const node of dialogue.nodes ?? []) {
			for (const [choiceIndex, choice] of (node.choices ?? []).entries()){
				if (choice.nextNodeId && !nodes.has(choice.nextNodeId)){
					addIssue('DIALOGUE_NEXT_NODE_MISSING', 'low', `Dialogue ${dialogue.id} node ${node.id} choice ${choiceIndex} links missing node ${choice.nextNodeId}`);
				} 
			}
		}
	}
	for (const textTemplate of world.textTemplates ?? []) {
		if (textTemplate.match?.primaryRole && !textTemplate.match.roles?.[textTemplate.match.primaryRole]) addIssue('TEXT_TEMPLATE_PRIMARY_ROLE_MISSING', 'low', `Text template ${textTemplate.name} primary role ${textTemplate.match.primaryRole} is not defined in roles`);
	}
	const counts: WorldValidationResult['counts'] = {
		critical: issues.filter((issue) => issue.level === 'critical').length,
		average: issues.filter((issue) => issue.level === 'average').length,
		low: issues.filter((issue) => issue.level === 'low').length,
		none: 0
	};
	const concernOrder: ValidationConcernLevel[] = ['critical', 'average', 'low', 'none'];
	const concernLevel = concernOrder.find((level) => level !== 'none' && counts[level] > 0) ?? 'none';
	return { concernLevel, canStart: counts.critical === 0, issues, counts };
}

export function createGameEngine(world: any, savedState?: RuntimeState): Engine {
	let state = savedState ? clone(savedState) : createRuntimeState(world);
	state.pairedVars ??= {};
	if (!state.log.length) {
		emitEvent(state, 'GAME_START', { audience: 'global' }, {});
		renderEvents(world, state);
	}

	return {
		getState: () => state,
		getView: () => getGameView(world, state),
		dispatch: (command: GameCommand) => {
			if (command.type === 'start-action') {
				const option = getGameView(world, state).availableActions.find((candidate) => candidate.id === command.actionOptionId);
				if (option) {
					startAction(world, state, option);
					simulate(world, state, option.executionTime);
				}
			}
			if (command.type === 'choose-dialogue') {
				chooseDialogue(world, state, command.choiceIndex);
				simulate(world, state, 0);
			}
			return getGameView(world, state);
		},
		save: () => JSON.stringify(state),
		load: (serialized: string) => {
			state = JSON.parse(serialized) as RuntimeState;
			state.pairedVars ??= {};
			return getGameView(world, state);
		},
		validate: () => validateWorld(world)
	};
}

export type * from './types';
export { evaluateAutonomyDecision, tickAutonomyCooldowns } from './autonomy';
