/**
 * What a heating installation needs on top of a line and a box.
 *
 * Two things set a heating plan apart from an energy diagram, and both are about temperature rather
 * than about amounts: every circuit is a **pair** of pipes -- the warm supply out, the cooled return
 * back -- and a store is **layered**, warm at the top and cold at the bottom. Neither changes what a
 * number means; they change how the picture says "warm" and "cold", which is what a person reading a
 * heating plan looks for first.
 */
import type { NodeGradient } from './types';

/**
 * The supply of a pair: warm. One literal for both themes, like every colour a user picks, and far
 * enough from the return in lightness as well as in hue to stay apart without colour vision.
 */
export const PAIR_SUPPLY_COLOR = '#F2884B';

/** The return of a pair: cold */
export const PAIR_RETURN_COLOR = '#4D8EF0';

/**
 * The temperature a layered store draws fully blue: what comes back out of a floor heating is about
 * this, and nothing in a heating plan is colder than that without being outside.
 */
export const GRADIENT_COLD = 20;

/** ... and fully red: a hot water tank after its legionella run, a boiler's supply */
export const GRADIENT_HOT = 60;

/** The two ends of the scale, as `[r, g, b]` -- the same blue and orange the pipes use */
const COLD_RGB: [number, number, number] = [0x4d, 0x8e, 0xf0];
const HOT_RGB: [number, number, number] = [0xe8, 0x5d, 0x3a];

/**
 * The colour of a temperature: blue at `cold`, red at `hot`, and in between the blend of the two --
 * which passes through a muted violet rather than through green, so a lukewarm layer does not look
 * like a different medium.
 *
 * @param value the temperature; null for unknown
 * @param cold drawn fully blue
 * @param hot drawn fully red
 * @returns an `rgb()` colour, or undefined for an unknown value or a scale of no width
 */
export function heatColor(value: number | null | undefined, cold: number, hot: number): string | undefined {
    if (value === null || value === undefined || !Number.isFinite(value) || cold === hot) {
        return undefined;
    }
    const position = Math.min(Math.max((value - cold) / (hot - cold), 0), 1);
    const mix = (a: number, b: number): number => Math.round(a + (b - a) * position);
    return `rgb(${mix(COLD_RGB[0], HOT_RGB[0])}, ${mix(COLD_RGB[1], HOT_RGB[1])}, ${mix(COLD_RGB[2], HOT_RGB[2])})`;
}

/** What a layered body is drawn with: the colour at its top and the one at its bottom */
export interface GradientColors {
    top: string;
    bottom: string;
}

/**
 * The colours of a layered store.
 *
 * A temperature that is not known yet -- an unbound field, a state not read so far -- leaves its end at
 * the fixed colour, hot at the top and cold at the bottom. That is what a store looks like in every
 * drawing of one, and it keeps an unconfigured tank from turning into a uniform grey.
 *
 * @param gradient the node's setting
 * @param top the temperature at the top, as resolved
 * @param bottom the temperature at the bottom, as resolved
 * @returns the two colours
 */
export function gradientColors(gradient: NodeGradient, top: number | null, bottom: number | null): GradientColors {
    const cold = gradient.cold ?? GRADIENT_COLD;
    const hot = gradient.hot ?? GRADIENT_HOT;
    return {
        top: heatColor(top, cold, hot) ?? `rgb(${HOT_RGB.join(', ')})`,
        bottom: heatColor(bottom, cold, hot) ?? `rgb(${COLD_RGB.join(', ')})`,
    };
}

/**
 * How far each pipe of a pair lies from the middle of the connection, in canvas units.
 *
 * A little more than the width of a pipe, so the gap between the two reads as a gap and not as a
 * hairline -- and grows with it, because the canvas is a coordinate system and a pair of 6-unit pipes
 * needs more room than one of 2.
 *
 * @param width the width of one pipe
 * @returns the offset of each pipe from the centre line
 */
export function pairOffset(width: number): number {
    return Math.max(width * 1.25 + 1, 3);
}
