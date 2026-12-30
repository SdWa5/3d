/** Up and down by steps: what stands begins to hang by it, and what hangs stands again where it meets something. */
import { restingHeight } from './drag.js';

const STEP_M = 0.05;
/** A top this little above the foot of a box is still below it. */
const TOUCH_M = 0.001;

/** The height some steps above the nearest whole one, or below it with less than 0. So the first step is half a one at least. */
export const stepped = (height, steps) => Number(((Math.round(height / STEP_M) + steps) * STEP_M).toFixed(4));

/**
 * What changes in the row of an item that goes up or down.
 *
 * @param {object} row
 * @param {number} steps down with less than 0
 * @param {object[]} cabinets the wall as it is then
 * @param {(id: string) => boolean} hangs whether a cabinet hangs, because such a one carries nothing
 * @returns {?object} null for an item that goes down and stands already
 */
export function raised({ id, fly }, steps, cabinets, hangs) {
    const { box, position_m: [, , height] } = cabinets.find((cabinet) => cabinet.id === id);
    // Its underside goes by whole steps. An item that lies has its foot, and so its height, elsewhere.
    const low = stepped(box.min[2], steps);
    const to = Number((height + low - box.min[2]).toFixed(4));
    if (steps > 0) {
        return { fly: { id: 'truss', ...fly, height_m: to } };
    }
    if (!fly) {
        return null;
    }
    const tops = cabinets
        .filter((other) => other.id !== id && !hangs(other.id) && other.box.max[2] <= box.min[2] + TOUCH_M)
        .map((other) => ({ id: other.id, top: restingHeight(box, [other.box]) }))
        .sort((a, b) => b.top - a.top);
    const [{ id: on, top }] = [...tops.filter((one) => one.top > 0), { id: 'floor', top: 0 }];

    return low > top + TOUCH_M ? { fly: { ...fly, height_m: to } } : { fly: undefined, on };
}
