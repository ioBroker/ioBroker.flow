/**
 * Where the stored diagrams use states: the function of the core, and the collector the js-controller starts
 * (`common.stateUsagesCollector`), run as the js-controller runs it - as its own process, talking through IPC.
 */
import { strict as assert } from 'node:assert';
import { fork } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

import { diagramLink, diagramUsages } from '../packages/core/src/stateUsages';
import type { FlowConfig } from '../packages/core/src/types';

/** A diagram that reads, writes and charts states in every place a diagram can */
const CONFIG: FlowConfig = {
    v: 1,
    canvas: { w: 300, h: 200 },
    nodes: [
        {
            id: 'pv',
            kind: 'source',
            label: 'PV',
            x: 0,
            y: 0,
            value: { expr: 'a + b', vars: { a: { oid: 'pv.0.east' }, b: { oid: 'pv.0.west' } } },
            badges: [{ src: { oid: 'pv.0.today' } }],
        },
        {
            id: 'heater',
            kind: 'sink',
            x: 0,
            y: 0,
            value: { oid: 'shelly.0.power' },
            action: { type: 'toggle', oid: 'shelly.0.switch' },
            text: '{{ val }} since {{ shelly.0.switch.lc }}',
        },
        {
            id: 'scene',
            kind: 'sink',
            label: 'Evening',
            x: 0,
            y: 0,
            action: { type: 'setValue', oid: 'scene.0.evening', value: true },
        },
    ],
    edges: [{ id: 'e1', from: 'pv', to: 'heater', value: { oid: 'pv.0.power' } }],
};

const DIAGRAM = { id: 'flow.0.diagrams.house', name: 'House' };

describe('where the diagrams use states', () => {
    it('lists every state per node and line, with how it is used', () => {
        const link = '#tab-flow/flow.0.diagrams.house';
        const at = (place: string): string[] => ['Diagram "House"', place];
        assert.deepEqual(diagramUsages(CONFIG, DIAGRAM), [
            { id: 'pv.0.east', access: ['read'], where: at('Node "PV"'), objectId: DIAGRAM.id, link },
            { id: 'pv.0.west', access: ['read'], where: at('Node "PV"'), objectId: DIAGRAM.id, link },
            { id: 'pv.0.today', access: ['read'], where: at('Node "PV"'), objectId: DIAGRAM.id, link },
            { id: 'shelly.0.power', access: ['read'], where: at('Node "heater"'), objectId: DIAGRAM.id, link },
            // toggled by a click and named in the caption: one entry that reads and writes
            {
                id: 'shelly.0.switch',
                access: ['read', 'write'],
                where: at('Node "heater"'),
                objectId: DIAGRAM.id,
                link,
            },
            // only written by a click
            { id: 'scene.0.evening', access: ['write'], where: at('Node "Evening"'), objectId: DIAGRAM.id, link },
            { id: 'pv.0.power', access: ['read'], where: at('Line "PV → heater"'), objectId: DIAGRAM.id, link },
        ]);
    });

    it('uses the texts of the language', () => {
        const usages = diagramUsages({ ...CONFIG, nodes: [CONFIG.nodes[2]], edges: [] }, DIAGRAM, {
            diagram: 'Diagramm „%s“',
            node: 'Knoten „%s“',
            line: 'Linie „%s“',
        });
        assert.deepEqual(usages[0].where, ['Diagramm „House“', 'Knoten „Evening“']);
    });

    it('links to the diagram in the admin tab', () => {
        assert.equal(diagramLink('flow.0.diagrams.pv'), '#tab-flow/flow.0.diagrams.pv');
    });

    describe('the collector, as the js-controller runs it', function () {
        // every test starts Node.js
        this.timeout(20_000);

        const root = path.join(__dirname, '..');
        const collectors: { name: string; file: string; execArgv: string[] }[] = [
            // the sources, through tsx
            { name: 'source', file: path.join(root, 'src-collector', 'stateUsages.ts'), execArgv: ['--import', 'tsx'] },
            // what is published, if it was built
            { name: 'build', file: path.join(root, 'lib', 'stateUsages.mjs'), execArgv: [] },
        ];

        /**
         * The objects of the stored diagrams, as the view `system/config` returns them: the key of a row is the
         * name of the object (`emit(doc.common.name, doc)`), not its ID
         */
        const rows = [
            {
                id: 'House',
                value: {
                    _id: 'flow.0.diagrams.house',
                    type: 'config',
                    common: { name: 'House' },
                    native: { flow: CONFIG },
                },
            },
            // not a diagram: skipped
            {
                id: 'flow.0.diagrams.broken',
                value: { _id: 'flow.0.diagrams.broken', type: 'config', common: {}, native: {} },
            },
            // not of this instance: skipped
            {
                id: 'Other',
                value: {
                    _id: 'flow.1.diagrams.other',
                    type: 'config',
                    common: { name: 'Other' },
                    native: { flow: CONFIG },
                },
            },
        ];

        /**
         * Start the collector, answer its calls like the js-controller and wait for its result
         *
         * @param collector the file and how to start it
         * @param request what is wanted
         * @returns the result and the calls it made
         */
        function run(
            collector: (typeof collectors)[number],
            request: Record<string, unknown>,
        ): Promise<{ result: any; calls: { method: string; args: unknown[] }[] }> {
            return new Promise((resolve, reject) => {
                const calls: { method: string; args: unknown[] }[] = [];
                const child = fork(collector.file, [], {
                    execArgv: collector.execArgv,
                    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
                    serialization: 'advanced',
                    cwd: root,
                });
                let output = '';
                child.stdout?.on('data', data => (output += data));
                child.stderr?.on('data', data => (output += data));
                const timer = setTimeout(() => {
                    child.kill();
                    reject(new Error(`no result: ${output}`));
                }, 15_000);
                child.on('message', (msg: any) => {
                    if (msg.type === 'result') {
                        clearTimeout(timer);
                        child.kill();
                        resolve({ result: msg.result, calls });
                    } else if (msg.type === 'call') {
                        calls.push({ method: msg.method, args: msg.args });
                        if (msg.method === 'getRequest') {
                            child.send({ type: 'reply', id: msg.id, result: request });
                        } else if (msg.method === 'getObjectView') {
                            child.send({ type: 'reply', id: msg.id, result: { rows } });
                        } else {
                            child.send({ type: 'reply', id: msg.id, error: `unknown method "${msg.method}"` });
                        }
                    }
                });
                child.on('exit', code => {
                    clearTimeout(timer);
                    reject(new Error(`ended with ${code} without result: ${output}`));
                });
            });
        }

        for (const collector of collectors) {
            it(`reads the stored diagrams of the instance and answers in the language (${collector.name})`, async function () {
                if (!existsSync(collector.file)) {
                    this.skip();
                }
                const { result, calls } = await run(collector, { instance: 'flow.0', lang: 'de' });

                assert.deepEqual(calls[1], {
                    method: 'getObjectView',
                    args: ['system', 'config', { startkey: 'flow.0.diagrams.', endkey: 'flow.0.diagrams.\u9999' }],
                });
                assert.equal(result.version, 1);
                assert.equal(result.error, undefined);
                assert.deepEqual(
                    result.usages.map((usage: { id: string }) => usage.id),
                    diagramUsages(CONFIG, DIAGRAM).map(usage => usage.id),
                );
                assert.deepEqual(result.usages[0].where, ['Diagramm „House“', 'Knoten „PV“']);
                assert.equal(result.usages[0].objectId, 'flow.0.diagrams.house');
                assert.equal(result.usages[0].link, '#tab-flow/flow.0.diagrams.house');
            });

            it(`answers only for the wanted IDs (${collector.name})`, async function () {
                if (!existsSync(collector.file)) {
                    this.skip();
                }
                const { result } = await run(collector, { instance: 'flow.0', ids: ['shelly.0.switch'] });

                assert.deepEqual(result.usages, [
                    {
                        id: 'shelly.0.switch',
                        access: ['read', 'write'],
                        where: ['Diagram "House"', 'Node "heater"'],
                        objectId: 'flow.0.diagrams.house',
                        link: '#tab-flow/flow.0.diagrams.house',
                    },
                ]);
            });
        }
    });
});
