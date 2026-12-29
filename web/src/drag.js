/**
 * Where a cabinet goes while it is dragged. A box is a world box in metres as PHP answers it,
 * `{min: [x, y, z], max: [x, y, z]}`. After the drop, PHP's answer replaces everything computed here.
 */
export const GRID_M = 0.25;
/** From here on, a cabinet lines up with anything in the wall. */
const CLOSE_M = 0.03;
const TOUCH_M = 0.001;

export function moved({ min, max }, [x, y, z = 0]) {
    return { min: [min[0] + x, min[1] + y, min[2] + z], max: [max[0] + x, max[1] + y, max[2] + z] };
}

const size = ({ min, max }, axis) => max[axis] - min[axis];

/** How much two boxes share along an axis. Below 0 it is the gap between them. */
const shared = (a, b, axis) => Math.min(a.max[axis], b.max[axis]) - Math.max(a.min[axis], b.min[axis]);
const overlaps = (a, b, axis) => shared(a, b, axis) > TOUCH_M;

/** Whether a box is meant to stand on another one: they share half of the smaller, across and back. */
const over = (a, b) => [0, 1].every((axis) => shared(a, b, axis) >= Math.min(size(a, axis), size(b, axis)) / 2 - TOUCH_M);

/** The boxes that do not stand on a box, neither directly nor through others. What stands on it falls when it goes. */
export function apart(box, others) {
    const carriers = [box];
    const rest = [];

    for (const other of [...others].sort((a, b) => a.min[2] - b.min[2])) {
        const carried = carriers.some((below) => Math.abs(other.min[2] - below.max[2]) <= TOUCH_M
            && overlaps(other, below, 0) && overlaps(other, below, 1));
        (carried ? carriers : rest).push(other);
    }

    return rest;
}

/** The highest top under a box, or the floor. */
export function restingHeight(box, others) {
    const below = others.filter((other) => overlaps(box, other, 0) && overlaps(box, other, 1));

    return Math.max(0, ...below.map((other) => other.max[2]));
}

/** Candidate shifts along one axis for edges, centres, the joint of two that touch, and equal gaps. */
function alignments(box, others, axis) {
    const [low, high] = [box.min[axis], box.max[axis]];
    const found = others.flatMap(({ min, max }) => [
        max[axis] - low,
        min[axis] - high,
        min[axis] - low,
        max[axis] - high,
        (min[axis] + max[axis] - low - high) / 2,
    ]);
    const row = others
        .filter((other) => overlaps(box, other, 1 - axis))
        .sort((a, b) => a.min[axis] - b.min[axis]);

    for (let index = 1; index < row.length; index += 1) {
        const [before, after] = [row[index - 1], row[index]];
        const gap = after.min[axis] - before.max[axis];

        if (gap >= -TOUCH_M) {
            found.push((before.max[axis] + after.min[axis] - low - high) / 2);
        }
        if (gap > TOUCH_M) {
            found.push(after.max[axis] + gap - low, before.min[axis] - gap - high);
        }
    }

    return found;
}

/** The smallest shift within a distance. */
const smallest = (shifts, within) => shifts
    .filter((shift) => Math.abs(shift) <= within)
    .sort((a, b) => Math.abs(a) - Math.abs(b))[0];

/**
 * The small move that puts a box where it is meant to go.
 *
 * It closes up to what is within reach, lines up with the rest of the wall within 3 cm, and else puts its centre on the
 * grid. A box that only grazes a neighbour goes beside it and not on top, if there is room.
 *
 * @param {object[]} others everything else, without what stands on the box
 * @param {object[]} standing those of the others that carry or block it, none for an item that hangs
 * @param {boolean} grid whether the grid holds it
 * @param {[number, number]} reach metres across and back, 0 for a direction in which the hand does not move
 * @returns {[number, number]} metres across and back
 */
export function snap(box, others, standing, grid, reach) {
    const within = reach.map((metres, axis) => metres && Math.min(Math.max(metres, CLOSE_M), size(box, axis) / 2));
    const near = others.filter((other) => [0, 1].every((axis) => shared(box, other, axis) >= -within[axis]));
    const by = [0, 1].map((axis) => {
        if (within[axis] === 0) {
            return 0;
        }

        const centre = (box.min[axis] + box.max[axis]) / 2;

        return smallest(alignments(box, near, axis), within[axis])
            ?? smallest(alignments(box, others, axis), CLOSE_M)
            ?? (grid ? Math.round(centre / GRID_M) * GRID_M - centre : 0);
    });
    const top = Math.max(0, ...standing.filter((other) => over(box, other)).map(({ max }) => max[2]));
    const fits = (shift) => restingHeight(moved(box, shift), standing) <= top + TOUCH_M;

    if (fits(by)) {
        return by;
    }

    const [beside] = [0, 1].filter((axis) => within[axis] > 0)
        .flatMap((axis) => standing
            .flatMap(({ min, max }) => [max[axis] - box.min[axis], min[axis] - box.max[axis]])
            .filter((way) => Math.abs(way) < size(box, axis) / 2)
            .map((way) => by.with(axis, way)))
        .filter(fits)
        .sort((a, b) => Math.hypot(...a) - Math.hypot(...b));

    return beside ?? by;
}
