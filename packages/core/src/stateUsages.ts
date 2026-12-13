/**
 * Where the stored diagrams use states, for the tab "Usage" of an object in admin.
 *
 * Admin asks every adapter where it uses an ID (`getStateUsages`). flow has no process that could
 * answer, so the js-controller starts `lib/stateUsages.mjs` (`common.stateUsagesCollector`), which
 * reads the stored diagrams and hands each one to {@link diagramUsages}.
 *
 * What a diagram reads is decided by {@link collectOids}, the list the hosts subscribe to, so a new
 * place for a state cannot be shown in the diagram and missing here. What it writes is the click
 * action: `toggle` reads and writes its state, `setValue` only writes it.
 */
import type { FlowConfig, FlowEdge, FlowNode } from './types';
import { collectOids } from './values';

/** How a state is used, as admin shows it: `read` is shown, `write` is written by a click */
export type StateUsageAccess = 'read' | 'write' | 'trigger';

/** One place where a diagram uses a state; the fields of `ioBroker.StateUsage` that flow fills */
export interface StateUsage {
    /** The state */
    id: string;
    /** How it is used here */
    access: StateUsageAccess[];
    /** The diagram and the node or line, in the requested language */
    where: string[];
    /** The object that holds the diagram, `flow.0.diagrams.<id>` */
    objectId: string;
    /** Opens the diagram in the admin tab */
    link: string;
}

/** The texts of the places, each with `%s` for the name */
export interface StateUsageTexts {
    /** e.g. `Diagram "%s"` */
    diagram: string;
    /** e.g. `Node "%s"` */
    node: string;
    /** e.g. `Line "%s"`, the name being `<from> → <to>` */
    line: string;
}

/** The English texts, for a language without its own */
export const STATE_USAGE_TEXTS: StateUsageTexts = {
    diagram: 'Diagram "%s"',
    node: 'Node "%s"',
    line: 'Line "%s"',
};

/**
 * The route of admin that opens a stored diagram in the tab of flow
 *
 * @param id the object of the diagram, e.g. `flow.0.diagrams.pv`
 * @returns e.g. `#tab-flow/flow.0.diagrams.pv`
 */
export function diagramLink(id: string): string {
    return `#tab-flow/${encodeURIComponent(id)}`;
}

/**
 * The name of a node as the editor shows it: its label, else its id
 *
 * @param node the node
 */
function nodeName(node: FlowNode | undefined): string {
    return node?.label?.trim() || node?.id || '?';
}

/**
 * Every state a diagram uses, one entry per node or line and state.
 *
 * @param config the diagram
 * @param diagram the object that holds it and its name
 * @param diagram.id e.g. `flow.0.diagrams.pv`
 * @param diagram.name the name shown in the list of the admin tab
 * @param texts the texts of the places in the wanted language
 * @returns the usages in the order of the nodes and lines
 */
export function diagramUsages(
    config: FlowConfig,
    diagram: { id: string; name: string },
    texts: StateUsageTexts = STATE_USAGE_TEXTS,
): StateUsage[] {
    const result: StateUsage[] = [];
    const where = texts.diagram.replace('%s', diagram.name);
    const link = diagramLink(diagram.id);
    const add = (place: string, access: Map<string, Set<StateUsageAccess>>): void => {
        for (const [id, kinds] of access) {
            result.push({
                id,
                access: (['read', 'write'] as const).filter(kind => kinds.has(kind)),
                where: [where, place],
                objectId: diagram.id,
                link,
            });
        }
    };

    for (const node of config.nodes || []) {
        const access = new Map<string, Set<StateUsageAccess>>();
        const mark = (id: string, kind: StateUsageAccess): void => {
            if (id) {
                let kinds = access.get(id);
                if (!kinds) {
                    kinds = new Set();
                    access.set(id, kinds);
                }
                kinds.add(kind);
            }
        };
        // the same list the hosts subscribe to, for this node alone
        for (const id of collectOids({ ...config, nodes: [node], edges: [] })) {
            mark(id, 'read');
        }
        const action = node.action;
        if (action?.oid && (action.type === 'toggle' || action.type === 'setValue')) {
            mark(action.oid, 'write');
        }
        add(texts.node.replace('%s', nodeName(node)), access);
    }

    const nodes = new Map((config.nodes || []).map(node => [node.id, node]));
    for (const edge of config.edges || []) {
        const access = new Map<string, Set<StateUsageAccess>>();
        for (const id of collectOids({ ...config, nodes: [], edges: [edge] })) {
            access.set(id, new Set(['read']));
        }
        add(texts.line.replace('%s', edgeName(edge, nodes)), access);
    }

    return result;
}

/**
 * The name of a line: the nodes it connects
 *
 * @param edge the line
 * @param nodes the nodes of the diagram by id
 */
function edgeName(edge: FlowEdge, nodes: Map<string, FlowNode>): string {
    return `${nodeName(nodes.get(edge.from))} → ${nodeName(nodes.get(edge.to))}`;
}
