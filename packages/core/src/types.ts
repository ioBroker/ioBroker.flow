/**
 * The configuration model of a flow diagram.
 *
 * The model is a **graph**: nodes carry a position, edges connect two nodes. Everything geometric --
 * the path an edge takes, where it attaches to a node, where its label sits -- is *computed* at
 * render time (see `geometry.ts`), never stored. That is the central difference to the hand-drawn
 * SVG paths of `iobroker.energiefluss-erweitert`, where moving one element invalidates every path
 * that touches it.
 *
 * `waypoints` on an edge is the escape hatch for the rare case where the computed route is wrong.
 */
// Type-only, and the one import this file has: the list of styles belongs to `styles.ts`, and a
// second copy of it here went out of date the first time a style was added
import type { DiagramStyleId } from './styles';

/** Point in canvas units */
export interface Point {
    x: number;
    y: number;
}

/** Rectangle in canvas units, `x`/`y` being the top-left corner */
export interface Rect extends Point {
    w: number;
    h: number;
}

/** Side of a node an edge attaches to. `auto` picks the side that faces the other node. */
export type Side = 'auto' | 'top' | 'right' | 'bottom' | 'left';

// ---------------------------------------------------------------------------
// Value sources
// ---------------------------------------------------------------------------

/** The rescaling a source can apply: factor, offset, sign, deadband, clamp -- in that order */
export interface SrcScaling {
    /** The raw value is multiplied by this (e.g. 0.001 to turn W into kW) */
    factor?: number;
    /** Added after `factor` */
    offset?: number;
    /** Flip the sign -- for meters that count the import as negative */
    invert?: boolean;
    /** Values whose absolute amount is below this are treated as exactly 0 (sensor noise) */
    deadband?: number;
    /** Clamp the result */
    min?: number;
    max?: number;
}

/** A plain ioBroker state, optionally rescaled */
export interface SrcState extends SrcScaling {
    /** ioBroker state id */
    oid: string;
}

/**
 * The value of the node this source belongs to, rescaled on its own -- for a charge level that comes
 * from the same state as the value, or a second line that shows the value in another form. A
 * reference, not a copy: binding the value to another state moves this along. Meaningless for the
 * value itself and for connections, which resolve it to nothing.
 */
export interface SrcSame extends SrcScaling {
    same: 'value';
}

/**
 * A value computed from other sources, e.g. `{ expr: 'pv - feedIn', vars: { pv: ..., feedIn: ... } }`.
 *
 * This replaces the fixed special cases of the predecessor (`convert`, `calculate_kw`,
 * `source_option`): whatever arithmetic a setup needs is written down, instead of being picked from
 * the list of cases somebody happened to implement.
 */
export interface SrcExpr {
    /** Arithmetic over the names in `vars`; `expr.ts` documents the supported syntax */
    expr: string;
    vars: Record<string, Src>;
}

/** A fixed number -- useful as a fallback or for a purely decorative edge */
export interface SrcConst {
    const: number;
}

export type Src = SrcState | SrcExpr | SrcConst | SrcSame;

export function isSrcState(src: Src): src is SrcState {
    return typeof (src as SrcState).oid === 'string';
}

export function isSrcExpr(src: Src): src is SrcExpr {
    return typeof (src as SrcExpr).expr === 'string';
}

export function isSrcConst(src: Src): src is SrcConst {
    return typeof (src as SrcConst).const === 'number';
}

export function isSrcSame(src: Src): src is SrcSame {
    return (src as SrcSame).same === 'value';
}

/** How a number is turned into the text under a node or next to an edge */
export interface ValueFormat {
    /**
     * Display unit. Empty or omitted: the unit of the state object, else the diagram's default. An
     * empty string counts as omitted -- older imports wrote one, and it must not hide the object's unit.
     * With `autoScale`, a base unit of `W`/`Wh`/`VA`/`var` is upgraded to `kW`/`MW`/... as needed.
     */
    unit?: string;
    /** Decimal places. Omitted means: derive from the magnitude (2 below 10, 1 below 100, else 0). */
    decimals?: number;
    /** Scale the unit by powers of 1000. Default: on for `W`, `Wh`, `VA`, `var`, `J`. */
    autoScale?: boolean;
}

// ---------------------------------------------------------------------------
// Nodes
// ---------------------------------------------------------------------------

/**
 * What a node *is*, which drives its default colour, its default icon and how it is drawn.
 * It carries no behaviour of its own -- an edge does not care what it connects.
 */
export type NodeKind =
    /** Produces energy: PV, wind, CHP */
    | 'source'
    /** Consumes energy: house, wallbox, heat pump */
    | 'sink'
    /** Stores energy: a battery -- draws a charge bar when `soc` is set */
    | 'storage'
    /** The public grid: import and export */
    | 'grid'
    /** A junction without a meaning of its own, used to route several edges through one point */
    | 'bus'
    /** Text only */
    | 'label'
    /** A picture */
    | 'image';

/**
 * How a node's body is drawn. `none` draws no body at all -- only the value, the icon and the label, for
 * a number that sits directly on the background or on a picture of the installation.
 */
export type NodeShape = 'circle' | 'rounded' | 'square' | 'none';

/** How far back the chart in a node reaches, see `history.ts` */
export type HistoryPeriod = '15m' | '30m' | '1h' | '3h' | '6h' | '12h' | '24h';

/** How a point in time is written, see `formatTimestamp` */
export type TimestampFormat = 'relative' | 'time' | 'datetime';

/**
 * A rule that changes how a node looks while its value meets a condition -- "below 20 % red".
 * The first matching rule of a node wins.
 */
export interface NodeRule {
    op: '<' | '<=' | '>' | '>=' | '==' | '!=';
    /** A number, or for `==` / `!=` also a text: a status like "Charging", or `true` */
    value: number | string;
    /** Accent colour while the rule applies */
    color?: string;
    /** Icon while the rule applies */
    icon?: string;
    /** Let the node pulse -- for the one thing that needs attention */
    blink?: boolean;
}

/** A key figure of the whole installation, computed from the nodes, see `rules.ts` */
export type NodeKpi = 'autarky' | 'selfConsumption';

/**
 * Where the text of a node goes: `inside` is the usual place -- the value in the body, the label
 * under it -- and the other four put label, value and extra values as one block beside the body.
 */
export type TextPosition = 'inside' | 'above' | 'below' | 'left' | 'right';

/**
 * A body drawn warm at the top and cold at the bottom, the way a buffer or a hot water tank is
 * layered. See `FlowNode.gradient`.
 */
export interface NodeGradient {
    /** The temperature at the top; omitted, the top is drawn hot */
    top?: Src;
    /** The temperature at the bottom; omitted, the bottom is drawn cold */
    bottom?: Src;
    /** The temperature drawn fully blue; default `GRADIENT_COLD` */
    cold?: number;
    /** The temperature drawn fully red; default `GRADIENT_HOT` */
    hot?: number;
}

/** What happens when the user clicks the node */
export interface NodeAction {
    type: 'none' | 'toggle' | 'setValue' | 'url' | 'view' | 'chart';
    /**
     * State written by `toggle` / `setValue`, state charted by `chart` -- for `chart` optional, the
     * value's own state when omitted
     */
    oid?: string;
    /** Value written by `setValue` */
    value?: string | number | boolean;
    /** Target of `url` */
    url?: string;
    /** Whether `url` opens in a new tab */
    newTab?: boolean;
    /** Target of `view` (vis-2 only) */
    view?: string;
}

/** A secondary value shown in small type below the main one */
export interface NodeBadge extends ValueFormat {
    src: Src;
    /** Prefix, e.g. "today" */
    label?: string;
    /**
     * Words for the raw state value instead of a number: `{ true: 'open', false: 'closed' }`. An
     * extra value is a switch as often as it is a number -- "1,00 l/min" under a node is nonsense
     * for a valve -- and the map is looked up with the raw value, exactly as `FlowNode.textMap` is.
     * A value the map does not name still shows as a number, so half a map is not a trap.
     */
    textMap?: Record<string, string>;
}

export interface FlowNode extends ValueFormat {
    id: string;
    kind: NodeKind;
    /** Centre of the node in canvas units */
    x: number;
    y: number;
    /** Defaults to the size of the shape, see `defaults.ts` */
    w?: number;
    h?: number;
    shape?: NodeShape;
    label?: string;
    /**
     * Name of a built-in icon (see `icons.tsx`), or a URL / data URI.
     *
     * Omitted means the default icon of the `kind`; an **empty string** means no icon at all, and the
     * value then sits in the middle of the node. The two have to be distinguishable, or a node can
     * never get rid of the icon its kind implies.
     */
    icon?: string;
    /** Accent colour. Omitted means: the theme colour of the `kind`. */
    color?: string;
    /** The number displayed inside the node */
    value?: Src;
    badges?: NodeBadge[];
    /** State of charge in percent -- `storage` only, drawn as a fill level */
    soc?: Src;
    action?: NodeAction;
    /** Hide the whole node while its value is 0 or unknown (e.g. a wallbox that is not plugged in) */
    hideWhenZero?: boolean;
    /**
     * Fill the node from the bottom in proportion to its value: at 75 with a maximum of 1400 it is
     * 5 % full. In the unit the value is shown in, before the automatic kW/MW scaling -- a PV array
     * metered in W gets 1400, not 1.4. A storage node fills with its `soc` instead.
     */
    levelMax?: number;
    /**
     * Draw the recorded past of the value into the node, over this period. Read from the default
     * history adapter of the installation; only a value that is a plain state has one.
     */
    history?: HistoryPeriod;
    /** Rules that change colour, icon or blinking with the value; the first that matches wins */
    rules?: NodeRule[];
    /**
     * What the node shows where its number would be.
     *
     * `text` is the raw state value as it is -- a status such as "Charging" -- and `none` is nothing
     * at all: the node is then its symbol and its label, and the symbol moves into the middle. The
     * value is still read either way, because rules, the fill level, the key figures and the worked
     * out flow all use it; only the line under the icon goes away.
     */
    display?: 'number' | 'text' | 'none';
    /**
     * Words for the raw state value: `{ "0": "Off", "1": "Charging" }`. A hit wins over the number,
     * whatever `display` says -- a map that is ignored because a second field says "number" is a
     * trap, and "1,00 l/min" for a valve is nonsense. `switchTextMap` writes the two of a switch.
     */
    textMap?: Record<string, string>;
    /** Minutes without an update after which the value counts as stale; overrides `defaults.staleAfter` */
    staleAfter?: number;
    /** Show a key figure of the installation instead of a value of its own */
    kpi?: NodeKpi;
    /**
     * Show today's energy under the value.
     *
     * With `src` it is read from there -- most inverters and meters count the day themselves, and
     * their own number is the one the user compares with the app of the manufacturer. Without it,
     * the history adapter integrates the node's value since midnight. A source counts in the unit
     * its state object declares, in kWh when it declares none.
     */
    energyToday?: { label?: string; src?: Src };
    /** Colour the node by a value between two limits, green to red -- a price, a load */
    colorScale?: { src: Src; min: number; max: number };
    /**
     * Draw the body warm at the top and cold at the bottom -- a buffer, a hot water tank. With
     * temperatures the two ends take their colour from a scale between `cold` and `hot`; without, it
     * is a fixed warm-to-cold blend. A node without a body draws its *symbol* that way instead, which
     * is what makes a radiator or a floor heating loop read as warm.
     */
    gradient?: NodeGradient;
    /**
     * Where label, value and extra values go. Beside the body they form one block, one line each --
     * the way a plan of an installation writes the temperatures next to the tank rather than into
     * it -- and the body keeps only its symbol, as large as it fits. Omitted: `inside`.
     */
    textPosition?: TextPosition;
    /** Content of a `label` node; a line break starts a new line */
    text?: string;
    /**
     * A sign in front of a caption, in its colour: a short `line` -- what a legend is made of -- or a
     * `dot`. The text is then drawn in the colour of the page, so the sign is what carries the colour.
     */
    marker?: 'line' | 'dot';
    /** Draw a caption as a tag: a rounded, tinted box in its colour, for a status such as "Heating" */
    pill?: boolean;
    /**
     * What this element does to what flows through it, when the diagram works its flows out itself.
     * Left out it follows the kind and the symbol, see `defaultRole` in `hydraulics.ts`.
     */
    hydraulic?: 'supply' | 'store' | 'gate' | 'driver' | 'meter' | 'demand' | 'pass';
    /** Font size of the value, in canvas units */
    fontSize?: number;
    /** Where the icon goes: above the value, or left of it. Omitted: left in a wide, low box, else above */
    iconPosition?: 'top' | 'left';
    /**
     * Show under the value when its state last changed (`lc`) or was last written (`ts`) -- the
     * difference matters for a sensor that reports the same number every minute. For a formula, the
     * most recent of its states counts.
     */
    timestamp?: 'lc' | 'ts';
    /** How `timestamp` is written: `relative` ("12 minutes ago", the default), `time` or `datetime` */
    timestampFormat?: TimestampFormat;
    /**
     * Size of the label below the node, relative to the diagram's label size (`defaults.labelSize`):
     * 1.5 is half as large again. Relative on purpose, so making every label larger stays one setting.
     */
    labelScale?: number;
}

// ---------------------------------------------------------------------------
// Edges
// ---------------------------------------------------------------------------

/**
 * How the sign of `value` is read.
 *
 * - `signed` -- one state for both directions: a positive value flows `from` to `to`, a negative one
 *   the other way. This is the normal case for a grid meter, and it is why one edge is enough here
 *   where the predecessor needs two (`powerLine-oid` *and* `powerLineReturn-oid`).
 * - `positive` -- only `from` to `to`; a negative value counts as 0.
 * - `split` -- two separate states: `value` for `from` to `to`, `reverse` for the opposite.
 */
export type EdgeMode = 'signed' | 'positive' | 'split';

export type EdgeCurve = 'bezier' | 'orthogonal' | 'straight';

export interface FlowEdge extends ValueFormat {
    id: string;
    /** Node id */
    from: string;
    /** Node id */
    to: string;
    fromSide?: Side;
    toSide?: Side;
    value: Src;
    mode?: EdgeMode;
    /** Second source, for `mode: 'split'` */
    reverse?: Src;
    /**
     * Colour of the line while energy flows `from` to `to`. Omitted means: the colour of the node the
     * energy comes from -- which is what makes a diagram readable without configuring anything.
     */
    color?: string;
    /** Colour for the opposite direction. Omitted means: the colour of the `to` node. */
    colorReverse?: string;
    /**
     * Draw the connection as two pipes side by side, the way every heating circuit is drawn: the
     * supply, which runs `from` -> `to`, and the return, which comes back. One value drives both -- the
     * dots on the return run the other way at the same speed. The supply lies on the left of the way
     * the connection was drawn, so a pair running to the right has its supply on top.
     *
     * `color` is then the colour of the supply (omitted: warm) and `returnColor` the one of the return
     * (omitted: cold); neither follows the nodes, because the two colours are what tells the pipes apart.
     */
    pair?: boolean;
    /** Colour of the return pipe of a `pair` */
    returnColor?: string;
    width?: number;
    /**
     * Absolute value below which the edge counts as idle: no animation, muted colour. In the base
     * unit -- watts, also for a meter that reports kilowatts.
     */
    threshold?: number;
    /** Do not draw the line at all while it is idle */
    hideWhenIdle?: boolean;
    /**
     * Draw the line only while this source is not 0 -- `true` or any non-zero number. An unknown
     * value (null) does not hide it, so a state that has not been loaded yet keeps the line.
     */
    visibleIf?: Src;
    /** Print the value next to the line */
    showValue?: boolean;
    /**
     * Words for the raw state value instead of the amount, exactly as `FlowNode.textMap`: a line
     * whose state is a switch reads "on" rather than "1.00 l/min". Only the label changes -- the
     * number still decides the direction, the threshold and how fast the dots run.
     */
    textMap?: Record<string, string>;
    curve?: EdgeCurve;
    /**
     * Where the middle segment of an `orthogonal` route runs, as a fraction of the way from the start
     * to the end: 0.5 (the default) is halfway, 0.2 close to `from`. Relative, so the segment keeps its
     * place between the two nodes when either of them moves. Only routes whose two ends leave in the
     * same orientation have a middle segment; every other route ignores this.
     */
    bend?: number;
    /** Fixed intermediate points; overrides the computed route */
    waypoints?: Point[];
}

// ---------------------------------------------------------------------------
// Canvas and document
// ---------------------------------------------------------------------------

export interface AnimationSettings {
    enabled?: boolean;
    /** Distance between two dots, in canvas units */
    gap?: number;
    /** Diameter of a dot, in canvas units */
    dotSize?: number;
    /** The absolute value at which a dot needs `refDuration` seconds to advance by one `gap` */
    refPower?: number;
    refDuration?: number;
    /** Clamp for the resulting duration, in seconds */
    minDuration?: number;
    maxDuration?: number;
}

export interface FlowCanvas {
    /** Width of the coordinate system. The diagram is scaled into whatever box the host gives it. */
    w: number;
    h: number;
    /** Background of the drawing area. Omitted means transparent. */
    background?: string;
    /** Snap grid of the editor, in canvas units. 0 disables snapping. */
    grid?: number;
}

/** Values inherited by every node and edge that does not override them */
export interface FlowDefaults extends ValueFormat {
    animation?: AnimationSettings;
    /**
     * Work out from the elements which line carries something, instead of asking for a state per
     * line. See `hydraulics.ts`; only lines without a reading of their own are touched.
     */
    hydraulics?: boolean;
    /** Line width of an edge */
    lineWidth?: number;
    /** Font size of node values, in canvas units */
    fontSize?: number;
    /**
     * Font size of the labels below the nodes and of the values on the connections, in canvas units.
     * Omitted: three quarters of `fontSize`.
     */
    labelSize?: number;
    /**
     * What flows through the diagram -- energy, water, gas or heat. It decides nothing at runtime;
     * the designer uses it for the unit, the dot speed, the wording and the templates it offers.
     */
    medium?: 'energy' | 'water' | 'gas' | 'heat';
    /**
     * Where the value of a connection goes: `beside` the line as text with a halo, or in a `chip`
     * -- a rounded tag sitting on the line, which reads on any background
     */
    edgeLabel?: 'beside' | 'chip';
    /** Minutes without an update after which a value counts as stale and its node is dimmed; 0/empty: never */
    staleAfter?: number;
    /** How boxes and lines are drawn, see `styles.ts`; omitted: `normal` */
    style?: DiagramStyleId;
}

export interface FlowConfig {
    /** Schema version -- bumped whenever `migrate.ts` has to convert an older document */
    v: 1;
    canvas: FlowCanvas;
    nodes: FlowNode[];
    edges: FlowEdge[];
    defaults?: FlowDefaults;
}

/**
 * A diagram stored centrally instead of inside the widget, so that one layout can be used from vis-2
 * and from the device manager at the same time. The host resolves it before rendering.
 */
export interface FlowConfigRef {
    $ref: string;
}

export type FlowConfigOrRef = FlowConfig | FlowConfigRef;

export function isConfigRef(config: FlowConfigOrRef): config is FlowConfigRef {
    return typeof (config as FlowConfigRef).$ref === 'string';
}
