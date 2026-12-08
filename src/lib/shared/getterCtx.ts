import type { GettersType } from "#lib/types/data/getters.d.ts";
import type { targetsWithVar, WorldEditor } from "./worldEditor";
import { getContext, hasContext, setContext } from "svelte";

export type ObjectsWithVarFromGetter = targetsWithVar | 'character/place'|'self'|'parameter'
export type ObjectsWithMetadata = 'place'|'item'|'character'|'action'|'world'|'autonomy'
export type allowedObjectsStructures = 'character' | 'character/place' | 'place' | 'item' | 'event' | 'action' | 'autonomy'
export interface GetterContextOptions{
    allowedGetters?:GettersType[]
    allowedObjects?:allowedObjectsStructures[]
    tempVars?:string[]
    selfVars?:string[]
    parameterVars?:string[]
    selfMetadata?:ObjectsWithMetadata
    actionCategories?:string[]
    editor?:WorldEditor
}
export interface GetterContextReference {
    get(): GetterContextOptions | undefined;
}

export function createGetterContextReference(
    get:GetterContextReference['get']
):GetterContextReference {
    return { get };
}

const GETTER_CONTEXT_KEY = Symbol('story-engine-getter-context');

export function provideGetterContext(context:GetterContextReference):void {
    setContext(GETTER_CONTEXT_KEY, context);
}

export function getGetterContext():GetterContextReference | undefined {
    return hasContext(GETTER_CONTEXT_KEY)
        ? getContext<GetterContextReference>(GETTER_CONTEXT_KEY)
        : undefined;
}
