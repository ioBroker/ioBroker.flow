/**
 * Where flow uses states: `common.stateUsagesCollector`, started by the js-controller of the host of the instance.
 *
 * flow has no process, so it cannot answer the message `getStateUsages` of admin itself. The
 * js-controller starts this file instead (built into `lib/stateUsages.mjs`, see `tasks.ts`) and talks to it
 * only through the IPC channel: the file asks what is wanted (`getRequest`), reads the stored diagrams
 * (`getObjectView`) and ends with `{ type: 'result', result }`. It has no database connection of its own.
 */
import { readFileSync } from 'node:fs';
import { diagramFromNative, diagramPrefix } from '../packages/core/src/storage';
import {
    diagramUsages,
    STATE_USAGE_TEXTS,
    type StateUsage,
    type StateUsageTexts,
} from '../packages/core/src/stateUsages';

/** What the js-controller hands over on `getRequest` */
interface Request {
    /** e.g. `flow.0` */
    instance: string;
    /** Only the usages of these IDs */
    ids?: string[];
    /** Language of the texts */
    lang?: string;
}

/** What the collector hands to the js-controller at the end */
interface Result {
    version: 1;
    /** The usages of the wanted IDs */
    usages: StateUsage[];
    /** The diagrams that could not be read */
    error?: string;
}

/** A reply of the js-controller to a call */
interface Reply {
    type: 'reply';
    id: number;
    result?: unknown;
    error?: string;
}

/** The calls waiting for their reply, by number */
const waiting = new Map<number, { resolve: (result: unknown) => void; reject: (error: Error) => void }>();
let lastId = 0;

process.on('message', (message: Reply) => {
    const call = message?.type === 'reply' ? waiting.get(message.id) : undefined;
    if (call) {
        waiting.delete(message.id);
        if (message.error) {
            call.reject(new Error(message.error));
        } else {
            call.resolve(message.result);
        }
    }
});

/**
 * Call a method of the js-controller
 *
 * @param method e.g. `getObjectView`
 * @param args its arguments
 */
function call<T>(method: string, ...args: unknown[]): Promise<T> {
    return new Promise((resolve, reject) => {
        const id = ++lastId;
        waiting.set(id, { resolve: resolve as (result: unknown) => void, reject });
        process.send!({ type: 'call', id, method, args });
    });
}

/**
 * Hand the result to the js-controller and end
 *
 * @param result the usages, and why some may be missing
 */
function finish(result: Result): void {
    process.send!({ type: 'result', result }, () => process.disconnect?.());
}

/**
 * The texts of the places in a language: from the dictionary that is published with the widgets, or from the
 * sources when running from the repository
 *
 * @param lang e.g. `de`
 */
function loadTexts(lang: string | undefined): StateUsageTexts {
    for (const language of [lang, 'en']) {
        if (!language || !/^[a-z]{2}(-[a-z]{2})?$/.test(language)) {
            continue;
        }
        for (const dir of ['../widgets/flow/i18n/', '../packages/translations/src/']) {
            try {
                const words = JSON.parse(readFileSync(new URL(`${dir}${language}.json`, import.meta.url), 'utf8'));
                if (words.usage_diagram && words.usage_node && words.usage_line) {
                    return { diagram: words.usage_diagram, node: words.usage_node, line: words.usage_line };
                }
            } catch {
                // not there, try the next
            }
        }
    }
    return STATE_USAGE_TEXTS;
}

/**
 * The name of a diagram as the admin tab lists it
 *
 * @param obj the object of the diagram
 * @param lang the wanted language
 */
function nameOf(obj: ioBroker.AnyObject, lang: string | undefined): string {
    const name = obj.common?.name;
    if (typeof name === 'string' && name) {
        return name;
    }
    if (name && typeof name === 'object') {
        const texts = name as Record<string, string>;
        return (lang && texts[lang]) || texts.en || Object.values(texts)[0] || obj._id;
    }
    return obj._id.split('.').pop() || obj._id;
}

async function main(): Promise<void> {
    const request = await call<Request>('getRequest');
    const instance = Number(request.instance.split('.').pop()) || 0;
    const prefix = diagramPrefix(instance);
    const { rows } = await call<{ rows: { id: string; value: ioBroker.AnyObject | null }[] }>(
        'getObjectView',
        'system',
        'config',
        { startkey: prefix, endkey: `${prefix}\u9999` },
    );

    const texts = loadTexts(request.lang);
    const wanted = request.ids ? new Set(request.ids) : null;
    const usages: StateUsage[] = [];
    const errors: string[] = [];
    // the key of a row of the view `config` is the name of the object, not its ID
    for (const { value } of rows) {
        if (!value || typeof value._id !== 'string' || !value._id.startsWith(prefix)) {
            continue;
        }
        const id = value._id;
        try {
            const config = diagramFromNative(value.native);
            if (!config) {
                continue;
            }
            for (const usage of diagramUsages(config, { id, name: nameOf(value, request.lang) }, texts)) {
                if (!wanted || wanted.has(usage.id)) {
                    usages.push(usage);
                }
            }
        } catch (e) {
            errors.push(`${id}: ${(e as Error).message}`);
        }
    }
    finish(errors.length ? { version: 1, usages, error: errors.join('; ') } : { version: 1, usages });
}

main().catch((e: unknown) => finish({ version: 1, usages: [], error: e instanceof Error ? e.message : String(e) }));
