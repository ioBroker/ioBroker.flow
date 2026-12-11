/**
 * Ready-made diagrams.
 *
 * This is the single biggest usability difference to the predecessor, where a new installation opens
 * an empty canvas and the user has to place every circle and draw every line before anything works.
 * Here they pick the shape of their house, and the only thing left is to say which state is the PV
 * power -- the layout, the colours, the directions and the routing are already right.
 *
 * The layouts are deliberately built around the *minimum number of states* a setup really needs. The
 * classic four-node diagram gets by with three: PV power, grid power and battery power, the latter
 * two signed. A diagram that asks for "grid import" and "grid feed-in" separately is asking the user
 * to solve a problem the `signed` edge mode already solves.
 */
import { PAIR_RETURN_COLOR, PAIR_SUPPLY_COLOR } from './heat';
import { mediumDefaults, MEDIA, type MediumId } from './media';
import { switchTextMap, SWITCH_OFF_COLOR } from './rules';
import type { FlowConfig, FlowEdge, FlowNode } from './types';

export type PresetId =
    | 'pv-home'
    | 'pv-battery-home'
    | 'pv-battery-wallbox'
    | 'pv-battery-heating'
    | 'grid-home'
    | 'water-house'
    | 'water-cistern'
    | 'gas-house'
    | 'heat-pump'
    | 'heat-hydraulic'
    | 'ventilation'
    | 'empty';

export interface PresetInfo {
    id: PresetId;
    /** i18n key of the name */
    label: string;
    /** i18n key of the one-line description */
    description: string;
    /** What flows through it; the designer offers the ones of the diagram's medium first */
    medium: MediumId;
}

export const PRESETS: PresetInfo[] = [
    {
        id: 'pv-battery-home',
        label: 'preset_pv_battery_home',
        description: 'preset_pv_battery_home_desc',
        medium: 'energy',
    },
    { id: 'pv-home', label: 'preset_pv_home', description: 'preset_pv_home_desc', medium: 'energy' },
    {
        id: 'pv-battery-wallbox',
        label: 'preset_pv_battery_wallbox',
        description: 'preset_pv_battery_wallbox_desc',
        medium: 'energy',
    },
    {
        id: 'pv-battery-heating',
        label: 'preset_pv_battery_heating',
        description: 'preset_pv_battery_heating_desc',
        medium: 'energy',
    },
    { id: 'grid-home', label: 'preset_grid_home', description: 'preset_grid_home_desc', medium: 'energy' },
    { id: 'water-house', label: 'preset_water_house', description: 'preset_water_house_desc', medium: 'water' },
    {
        id: 'water-cistern',
        label: 'preset_water_cistern',
        description: 'preset_water_cistern_desc',
        medium: 'water',
    },
    { id: 'gas-house', label: 'preset_gas_house', description: 'preset_gas_house_desc', medium: 'gas' },
    {
        id: 'heat-hydraulic',
        label: 'preset_heat_hydraulic',
        description: 'preset_heat_hydraulic_desc',
        medium: 'heat',
    },
    { id: 'heat-pump', label: 'preset_heat_pump', description: 'preset_heat_pump_desc', medium: 'heat' },
    { id: 'ventilation', label: 'preset_ventilation', description: 'preset_ventilation_desc', medium: 'heat' },
    { id: 'empty', label: 'preset_empty', description: 'preset_empty_desc', medium: 'energy' },
];

/**
 * The four air streams of a ventilation unit, by temperature: cold outdoor air, the exhaust that gave
 * its heat away, the warmed supply air, and the warm extract air it was taken from.
 */
const AIR = {
    outdoor: PAIR_RETURN_COLOR,
    exhaust: '#7F8EA3',
    supply: PAIR_SUPPLY_COLOR,
    extract: '#E3A73A',
};

/** Translates an i18n key; the editor passes the host's `I18n.t` */
export type Translator = (key: string) => string;

/** Watts, because that is what virtually every inverter and meter adapter in ioBroker reports */
const BASE_DEFAULTS: FlowConfig['defaults'] = {
    unit: 'W',
    lineWidth: 3,
    fontSize: 17,
};

/** The same, for a diagram that carries something else: the unit and the dot speed of that medium */
function defaultsOf(medium: MediumId): FlowConfig['defaults'] {
    return { ...BASE_DEFAULTS, ...mediumDefaults(medium) };
}

function node(partial: FlowNode): FlowNode {
    return partial;
}

function edge(partial: FlowEdge): FlowEdge {
    return partial;
}

/**
 * A heating circuit between two elements: supply and return as one connection, routed at right
 * angles like the pipes of a plan, and without a number on it -- a plan shows temperatures at the
 * elements, not on the pipes.
 */
function circuit(from: string, to: string, fromSide: FlowEdge['fromSide'], toSide: FlowEdge['toSide']): FlowEdge {
    return {
        id: `${from}-${to}`,
        from,
        to,
        value: { oid: '' },
        mode: 'positive',
        pair: true,
        curve: 'orthogonal',
        fromSide,
        toSide,
        showValue: false,
    };
}

/** A temperature under a value: "Soll 50 °C", "Raum 21,5 °C" */
function temperature(label: string): NonNullable<FlowNode['badges']>[number] {
    return { label, src: { oid: '' }, unit: '°C', decimals: 1 };
}

/** A circulator as the palette places one: its state is a switch, and off it turns grey */
function circulator(id: string, x: number, y: number, t: Translator): FlowNode {
    return {
        id,
        kind: 'bus',
        icon: 'circpump',
        x,
        y,
        w: 46,
        h: 46,
        label: t('palette_pump'),
        value: { oid: '' },
        display: 'text',
        textMap: switchTextMap(t('state_on'), t('state_off')),
        color: MEDIA.heat.accent,
        rules: [{ op: '==', value: 0, color: SWITCH_OFF_COLOR }],
        textPosition: 'below',
    };
}

/** One line of a legend: a short stroke in the colour, and what it means */
function legend(id: string, x: number, y: number, text: string, color: string): FlowNode {
    return { id, kind: 'label', x, y, w: 140, h: 26, text, marker: 'line', color, fontSize: 14 };
}

/**
 * Build one of the ready-made diagrams.
 *
 * Every value source is left empty on purpose: the editor opens on the first node right after, and a
 * preset that came with somebody else's state ids would be worse than one that comes with none.
 *
 * @param id which preset
 * @param t translates the node labels
 * @returns a complete, valid document
 */
export function buildPreset(id: PresetId, t: Translator): FlowConfig {
    switch (id) {
        case 'pv-home':
            return {
                v: 1,
                canvas: { w: 820, h: 470, grid: 10 },
                defaults: { ...BASE_DEFAULTS },
                nodes: [
                    node({ id: 'pv', kind: 'source', x: 210, y: 120, icon: 'solar', label: t('node_pv') }),
                    node({ id: 'grid', kind: 'grid', x: 210, y: 350, icon: 'grid', label: t('node_grid') }),
                    node({ id: 'home', kind: 'sink', x: 610, y: 235, icon: 'house', label: t('node_home') }),
                ],
                edges: [
                    edge({ id: 'pv-home', from: 'pv', to: 'home', value: { oid: '' }, mode: 'positive' }),
                    edge({ id: 'grid-home', from: 'grid', to: 'home', value: { oid: '' }, mode: 'signed' }),
                ],
            };

        case 'pv-battery-home':
            return {
                v: 1,
                canvas: { w: 900, h: 560, grid: 10 },
                defaults: { ...BASE_DEFAULTS },
                nodes: [
                    node({ id: 'pv', kind: 'source', x: 450, y: 100, icon: 'solar', label: t('node_pv') }),
                    node({ id: 'grid', kind: 'grid', x: 140, y: 400, icon: 'grid', label: t('node_grid') }),
                    node({
                        id: 'battery',
                        kind: 'storage',
                        x: 760,
                        y: 400,
                        icon: 'battery',
                        label: t('node_battery'),
                        soc: { oid: '' },
                    }),
                    node({ id: 'home', kind: 'sink', x: 450, y: 330, icon: 'house', label: t('node_home') }),
                ],
                edges: [
                    edge({ id: 'pv-home', from: 'pv', to: 'home', value: { oid: '' }, mode: 'positive' }),
                    edge({ id: 'grid-home', from: 'grid', to: 'home', value: { oid: '' }, mode: 'signed' }),
                    // Positive discharges into the house, negative charges the battery -- one state
                    edge({ id: 'battery-home', from: 'battery', to: 'home', value: { oid: '' }, mode: 'signed' }),
                ],
            };

        case 'pv-battery-wallbox':
            return {
                v: 1,
                canvas: { w: 940, h: 620, grid: 10 },
                defaults: { ...BASE_DEFAULTS },
                nodes: [
                    node({ id: 'pv', kind: 'source', x: 470, y: 100, icon: 'solar', label: t('node_pv') }),
                    node({ id: 'grid', kind: 'grid', x: 130, y: 300, icon: 'grid', label: t('node_grid') }),
                    node({
                        id: 'battery',
                        kind: 'storage',
                        x: 810,
                        y: 300,
                        icon: 'battery',
                        label: t('node_battery'),
                        soc: { oid: '' },
                    }),
                    // A junction, so five elements share one crossing point instead of every line
                    // running to every other node
                    node({ id: 'bus', kind: 'bus', x: 470, y: 300 }),
                    node({ id: 'home', kind: 'sink', x: 320, y: 510, icon: 'house', label: t('node_home') }),
                    node({
                        id: 'wallbox',
                        kind: 'sink',
                        x: 630,
                        y: 510,
                        icon: 'wallbox',
                        label: t('node_wallbox'),
                        hideWhenZero: false,
                    }),
                ],
                edges: [
                    edge({ id: 'pv-bus', from: 'pv', to: 'bus', value: { oid: '' }, mode: 'positive' }),
                    edge({ id: 'grid-bus', from: 'grid', to: 'bus', value: { oid: '' }, mode: 'signed' }),
                    edge({ id: 'battery-bus', from: 'battery', to: 'bus', value: { oid: '' }, mode: 'signed' }),
                    edge({ id: 'bus-home', from: 'bus', to: 'home', value: { oid: '' }, mode: 'positive' }),
                    edge({ id: 'bus-wallbox', from: 'bus', to: 'wallbox', value: { oid: '' }, mode: 'positive' }),
                ],
            };

        case 'pv-battery-heating':
            return {
                v: 1,
                canvas: { w: 940, h: 620, grid: 10 },
                defaults: { ...BASE_DEFAULTS },
                nodes: [
                    node({ id: 'pv', kind: 'source', x: 470, y: 100, icon: 'solar', label: t('node_pv') }),
                    node({ id: 'grid', kind: 'grid', x: 130, y: 300, icon: 'grid', label: t('node_grid') }),
                    node({
                        id: 'battery',
                        kind: 'storage',
                        x: 810,
                        y: 300,
                        icon: 'battery',
                        label: t('node_battery'),
                        soc: { oid: '' },
                    }),
                    node({ id: 'bus', kind: 'bus', x: 470, y: 300 }),
                    node({ id: 'home', kind: 'sink', x: 320, y: 510, icon: 'house', label: t('node_home') }),
                    node({
                        id: 'heatpump',
                        kind: 'sink',
                        x: 630,
                        y: 510,
                        icon: 'heatpump',
                        label: t('node_heatpump'),
                    }),
                ],
                edges: [
                    edge({ id: 'pv-bus', from: 'pv', to: 'bus', value: { oid: '' }, mode: 'positive' }),
                    edge({ id: 'grid-bus', from: 'grid', to: 'bus', value: { oid: '' }, mode: 'signed' }),
                    edge({ id: 'battery-bus', from: 'battery', to: 'bus', value: { oid: '' }, mode: 'signed' }),
                    edge({ id: 'bus-home', from: 'bus', to: 'home', value: { oid: '' }, mode: 'positive' }),
                    edge({ id: 'bus-heatpump', from: 'bus', to: 'heatpump', value: { oid: '' }, mode: 'positive' }),
                ],
            };

        case 'water-house':
            return {
                v: 1,
                canvas: { w: 860, h: 470, grid: 10 },
                defaults: defaultsOf('water'),
                nodes: [
                    node({
                        id: 'meter',
                        kind: 'grid',
                        x: 160,
                        y: 235,
                        icon: 'watermeter',
                        label: t('node_water_meter'),
                    }),
                    node({ id: 'home', kind: 'sink', x: 470, y: 235, icon: 'house', label: t('node_home') }),
                    node({ id: 'bath', kind: 'sink', x: 740, y: 120, icon: 'shower', label: t('node_bath') }),
                    node({ id: 'garden', kind: 'sink', x: 740, y: 350, icon: 'sprinkler', label: t('node_garden') }),
                ],
                edges: [
                    edge({ id: 'meter-home', from: 'meter', to: 'home', value: { oid: '' }, mode: 'positive' }),
                    edge({ id: 'home-bath', from: 'home', to: 'bath', value: { oid: '' }, mode: 'positive' }),
                    edge({ id: 'home-garden', from: 'home', to: 'garden', value: { oid: '' }, mode: 'positive' }),
                ],
            };

        case 'water-cistern':
            return {
                v: 1,
                canvas: { w: 900, h: 560, grid: 10 },
                defaults: defaultsOf('water'),
                nodes: [
                    node({ id: 'rain', kind: 'source', x: 200, y: 120, icon: 'rain', label: t('node_rain') }),
                    node({
                        id: 'cistern',
                        kind: 'storage',
                        x: 450,
                        y: 300,
                        icon: 'tank',
                        label: t('node_cistern'),
                        // A cistern shows how full it is, which is the number its sensor reports
                        soc: { oid: '' },
                    }),
                    node({
                        id: 'meter',
                        kind: 'grid',
                        x: 200,
                        y: 480,
                        icon: 'watermeter',
                        label: t('node_water_meter'),
                    }),
                    node({ id: 'home', kind: 'sink', x: 760, y: 180, icon: 'house', label: t('node_home') }),
                    node({ id: 'garden', kind: 'sink', x: 760, y: 430, icon: 'sprinkler', label: t('node_garden') }),
                ],
                edges: [
                    edge({ id: 'rain-cistern', from: 'rain', to: 'cistern', value: { oid: '' }, mode: 'positive' }),
                    // Around the cistern, not through it: the mains reach the house on their own
                    edge({
                        id: 'meter-home',
                        from: 'meter',
                        to: 'home',
                        value: { oid: '' },
                        mode: 'positive',
                        curve: 'orthogonal',
                        fromSide: 'right',
                        toSide: 'left',
                        bend: 0.85,
                    }),
                    edge({ id: 'cistern-home', from: 'cistern', to: 'home', value: { oid: '' }, mode: 'positive' }),
                    edge({
                        id: 'cistern-garden',
                        from: 'cistern',
                        to: 'garden',
                        value: { oid: '' },
                        mode: 'positive',
                    }),
                ],
            };

        case 'grid-home':
            return {
                v: 1,
                canvas: { w: 700, h: 320, grid: 10 },
                defaults: { ...BASE_DEFAULTS },
                nodes: [
                    node({ id: 'grid', kind: 'grid', x: 160, y: 160, icon: 'grid', label: t('node_grid') }),
                    node({ id: 'home', kind: 'sink', x: 540, y: 160, icon: 'house', label: t('node_home') }),
                ],
                edges: [
                    edge({
                        id: 'grid-home',
                        from: 'grid',
                        to: 'home',
                        value: { oid: '' },
                        mode: 'signed',
                        showValue: true,
                    }),
                ],
            };

        case 'gas-house':
            return {
                v: 1,
                canvas: { w: 860, h: 470, grid: 10 },
                defaults: defaultsOf('gas'),
                nodes: [
                    node({ id: 'meter', kind: 'grid', x: 160, y: 235, icon: 'meter', label: t('node_gas_meter') }),
                    node({ id: 'home', kind: 'sink', x: 470, y: 235, icon: 'house', label: t('node_home') }),
                    node({ id: 'heating', kind: 'sink', x: 740, y: 120, icon: 'boiler', label: t('node_heating') }),
                    node({ id: 'stove', kind: 'sink', x: 740, y: 350, icon: 'stove', label: t('node_stove') }),
                ],
                edges: [
                    edge({ id: 'meter-home', from: 'meter', to: 'home', value: { oid: '' }, mode: 'positive' }),
                    edge({ id: 'home-heating', from: 'home', to: 'heating', value: { oid: '' }, mode: 'positive' }),
                    edge({ id: 'home-stove', from: 'home', to: 'stove', value: { oid: '' }, mode: 'positive' }),
                ],
            };

        case 'heat-pump':
            return {
                v: 1,
                canvas: { w: 900, h: 560, grid: 10 },
                defaults: defaultsOf('heat'),
                nodes: [
                    node({ id: 'pump', kind: 'source', x: 180, y: 150, icon: 'heatpump', label: t('node_heatpump') }),
                    node({ id: 'solar', kind: 'source', x: 180, y: 400, icon: 'sun', label: t('node_solar_thermal') }),
                    node({
                        id: 'buffer',
                        kind: 'storage',
                        x: 470,
                        y: 275,
                        icon: 'heatstorage',
                        label: t('node_buffer'),
                        // A buffer is as full as it is warm: the sensor on top of it says so
                        soc: { oid: '' },
                    }),
                    node({
                        id: 'heating',
                        kind: 'sink',
                        x: 760,
                        y: 150,
                        icon: 'radiator',
                        label: t('node_heating_circuit'),
                    }),
                    node({ id: 'water', kind: 'sink', x: 760, y: 400, icon: 'boiler', label: t('node_hot_water') }),
                ],
                edges: [
                    edge({ id: 'pump-buffer', from: 'pump', to: 'buffer', value: { oid: '' }, mode: 'positive' }),
                    edge({ id: 'solar-buffer', from: 'solar', to: 'buffer', value: { oid: '' }, mode: 'positive' }),
                    edge({ id: 'buffer-heating', from: 'buffer', to: 'heating', value: { oid: '' }, mode: 'positive' }),
                    edge({ id: 'buffer-water', from: 'buffer', to: 'water', value: { oid: '' }, mode: 'positive' }),
                ],
            };

        case 'heat-hydraulic':
            // The plan of a heat pump installation as a heating engineer draws it: the outdoor unit,
            // the switching valve that sends the heat to the hot water or to the buffer, and two
            // circuits behind the buffer -- a mixed floor heating and the radiators upstairs. The
            // temperatures sit beside the elements, the pipes are pairs, the stores are layered
            return {
                v: 1,
                canvas: { w: 1100, h: 980, grid: 10 },
                defaults: { ...defaultsOf('heat'), labelSize: 15 },
                nodes: [
                    legend('legend-supply', 100, 40, t('node_supply'), PAIR_SUPPLY_COLOR),
                    legend('legend-return', 100, 70, t('node_return'), PAIR_RETURN_COLOR),
                    node({
                        id: 'mode',
                        kind: 'label',
                        x: 990,
                        y: 45,
                        w: 150,
                        h: 32,
                        text: '{{ val }}',
                        value: { oid: '' },
                        pill: true,
                        marker: 'dot',
                        color: '#E0901A',
                        fontSize: 15,
                    }),
                    node({
                        id: 'heatpump',
                        kind: 'source',
                        icon: 'outdoorunit',
                        shape: 'rounded',
                        x: 200,
                        y: 330,
                        w: 230,
                        h: 150,
                        label: t('node_heatpump'),
                        textPosition: 'above',
                    }),
                    node({
                        id: 'station',
                        kind: 'bus',
                        icon: 'valve3',
                        shape: 'rounded',
                        x: 540,
                        y: 330,
                        w: 130,
                        h: 100,
                        label: t('node_station'),
                        value: { oid: '' },
                        unit: 'bar',
                        decimals: 1,
                        textPosition: 'above',
                    }),
                    node({
                        id: 'dhw',
                        kind: 'storage',
                        icon: 'coil',
                        shape: 'rounded',
                        x: 900,
                        y: 330,
                        w: 110,
                        h: 220,
                        label: t('node_hot_water'),
                        value: { oid: '' },
                        unit: '°C',
                        decimals: 1,
                        // The temperature it shows is the one at the top; the bottom has a sensor of its own
                        gradient: { top: { same: 'value' }, bottom: { oid: '' } },
                        badges: [
                            { ...temperature(t('badge_target')), decimals: 0 },
                            {
                                label: t('badge_circulation'),
                                src: { oid: '' },
                                textMap: switchTextMap(t('state_on'), t('state_off')),
                            },
                        ],
                        textPosition: 'above',
                    }),
                    node({
                        id: 'outdoor',
                        kind: 'bus',
                        icon: 'thermometer',
                        shape: 'none',
                        x: 110,
                        y: 580,
                        w: 50,
                        h: 70,
                        label: t('node_outdoor'),
                        value: { oid: '' },
                        unit: '°C',
                        decimals: 1,
                        badges: [temperature(t('badge_average'))],
                        textPosition: 'right',
                    }),
                    node({
                        id: 'buffer',
                        kind: 'storage',
                        icon: '',
                        shape: 'rounded',
                        x: 330,
                        y: 730,
                        w: 120,
                        h: 200,
                        label: t('node_buffer'),
                        value: { oid: '' },
                        unit: '°C',
                        decimals: 1,
                        gradient: { top: { same: 'value' }, bottom: { oid: '' } },
                        textPosition: 'left',
                    }),
                    node({
                        id: 'mixer',
                        kind: 'bus',
                        icon: 'mixer',
                        x: 515,
                        y: 730,
                        w: 54,
                        h: 54,
                        label: t('palette_mixer'),
                        value: { oid: '' },
                        unit: '%',
                        textPosition: 'below',
                    }),
                    circulator('pump-floor', 640, 730, t),
                    node({
                        id: 'floor',
                        kind: 'sink',
                        icon: 'floorheating',
                        shape: 'rounded',
                        x: 820,
                        y: 730,
                        w: 130,
                        h: 90,
                        label: t('node_floor_heating'),
                        value: { oid: '' },
                        unit: '°C',
                        decimals: 1,
                        badges: [temperature(t('badge_target')), temperature(t('badge_room'))],
                        textPosition: 'above',
                    }),
                    circulator('pump-radiators', 640, 890, t),
                    node({
                        id: 'radiators',
                        kind: 'sink',
                        icon: 'columnradiator',
                        shape: 'none',
                        x: 1000,
                        y: 730,
                        w: 110,
                        h: 90,
                        label: t('node_radiators'),
                        value: { oid: '' },
                        unit: '°C',
                        decimals: 1,
                        // No body to layer: the columns themselves are warm at the top
                        gradient: {},
                        badges: [temperature(t('badge_target')), temperature(t('badge_room'))],
                        textPosition: 'above',
                    }),
                ],
                edges: [
                    circuit('heatpump', 'station', 'right', 'left'),
                    circuit('station', 'dhw', 'right', 'left'),
                    circuit('station', 'buffer', 'bottom', 'top'),
                    circuit('buffer', 'mixer', 'right', 'left'),
                    circuit('mixer', 'pump-floor', 'right', 'left'),
                    circuit('pump-floor', 'floor', 'right', 'left'),
                    circuit('buffer', 'pump-radiators', 'bottom', 'left'),
                    circuit('pump-radiators', 'radiators', 'right', 'bottom'),
                ],
            };

        case 'ventilation':
            // A ventilation unit with heat recovery: four air streams, two pairs -- the outdoor air in
            // and the exhaust out on one side, the supply air in and the extract air out on the
            // other. The unit shows how much of the heat it keeps in the house, worked out from the
            // three temperatures that say so
            return {
                v: 1,
                canvas: { w: 940, h: 560, grid: 10 },
                // Air is counted in m³/h, not in watts: against the heat medium's 8 kW every flow of a
                // house would crawl at the slowest speed. 150 m³/h is a unit running at a middle stage
                defaults: { ...defaultsOf('heat'), labelSize: 15, animation: { refPower: 150 } },
                nodes: [
                    legend('legend-outdoor', 100, 40, t('node_air_outdoor'), AIR.outdoor),
                    legend('legend-exhaust', 100, 70, t('node_air_exhaust'), AIR.exhaust),
                    legend('legend-supply', 280, 40, t('node_air_supply'), AIR.supply),
                    legend('legend-extract', 280, 70, t('node_air_extract'), AIR.extract),
                    node({
                        id: 'outdoor',
                        kind: 'source',
                        icon: 'thermometer',
                        x: 140,
                        y: 330,
                        label: t('node_outdoor'),
                        value: { oid: '' },
                        unit: '°C',
                        decimals: 1,
                    }),
                    node({
                        id: 'unit',
                        kind: 'bus',
                        icon: 'hrv',
                        shape: 'rounded',
                        x: 470,
                        y: 330,
                        w: 190,
                        h: 130,
                        label: t('node_ventilation'),
                        // How much of the heat stays: what the supply air gained over the outdoor
                        // air, against what the extract air had to give
                        value: {
                            expr: '(supply - outdoor) / (extract - outdoor) * 100',
                            vars: { supply: { oid: '' }, outdoor: { oid: '' }, extract: { oid: '' } },
                        },
                        unit: '%',
                        decimals: 0,
                        badges: [temperature(t('node_air_supply')), temperature(t('node_air_exhaust'))],
                        textPosition: 'above',
                    }),
                    node({
                        id: 'rooms',
                        kind: 'sink',
                        icon: 'house',
                        x: 800,
                        y: 330,
                        label: t('node_rooms'),
                        value: { oid: '' },
                        unit: '°C',
                        decimals: 1,
                    }),
                ],
                edges: [
                    // Supply is the left of the way a pair runs: drawn to the right, the outdoor air
                    // comes in on top and the exhaust leaves below it
                    {
                        ...circuit('outdoor', 'unit', 'right', 'left'),
                        color: AIR.outdoor,
                        returnColor: AIR.exhaust,
                        unit: 'm³/h',
                        showValue: true,
                    },
                    {
                        ...circuit('unit', 'rooms', 'right', 'left'),
                        color: AIR.supply,
                        returnColor: AIR.extract,
                        unit: 'm³/h',
                        showValue: true,
                    },
                ],
            };

        case 'empty':
        default:
            return { v: 1, canvas: { w: 900, h: 560, grid: 10 }, defaults: { ...BASE_DEFAULTS }, nodes: [], edges: [] };
    }
}
