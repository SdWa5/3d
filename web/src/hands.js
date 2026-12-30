/**
 * Placing and removing with the eyes of the person, as in games that are built of blocks.
 *
 * What the hand holds is shown see-through where it would stand: on the floor or the top one looks at, beside or in front of a
 * cabinet one looks at from there, and on top of it when one looks at the upper third of its side. The last slot is the empty
 * hand, with which nothing is drawn over the view. It selects what stands there already, to turn, tip or lift it.
 */
import { moved, restingHeight, snap } from './drag.js';
import { tipped, turned } from './lying.js';

const REACH_M = 8;
/** Half a step of the grid, so there is always a line near. */
const CLOSE_M = 0.125;
/** On top of a cabinet its edges and its middle come before the grid. */
const TOP_M = 0.5;
const SLOTS = 9;
const EMPTY = 'Empty hand';

const meet = (a, b) => [0, 1, 2].every((axis) => a.min[axis] < b.max[axis] && b.min[axis] < a.max[axis]);

/** Where the middle of a footprint goes, and how far it may close up across and back. Null below a cabinet. */
function goal({ point, side }, box, [width, depth]) {
    if (!box) {
        return { at: point, reach: [CLOSE_M, CLOSE_M] };
    }
    if (side[2] === 1) {
        return { at: point, reach: [TOP_M, TOP_M] };
    }
    if (side[2] === -1) {
        return null;
    }
    const { min, max } = box;
    const middle = [0, 1].map((axis) => (min[axis] + max[axis]) / 2);
    if (point[2] > (min[2] + 2 * max[2]) / 3) {
        return { at: middle, reach: [CLOSE_M, CLOSE_M] };
    }

    return side[0] === 0
        ? { at: [middle[0], side[1] < 0 ? min[1] - depth / 2 : max[1] + depth / 2], reach: [CLOSE_M, 0] }
        : { at: [side[0] < 0 ? min[0] - width / 2 : max[0] + width / 2, min[1] + depth / 2], reach: [0, CLOSE_M] };
}

/**
 * @param {HTMLElement} bar holds the slots
 * @param {{cabinets: () => object[], standing: () => object[], grid: () => boolean, kind: (id: string) => object}} wall
 * @param {{put: (device: object, place: object) => void, remove: (id: string) => void, select: (id: ?string) => void, lift: (steps: number) => boolean}} acts
 *     `lift` moves the selected item and returns whether there is one that hangs
 */
export function createHands(bar, room, wall, acts) {
    /** The devices within reach, and null for the empty hand behind them. */
    let slots = [];
    let [held, way, target, place] = [0, { yaw: 0, pitch: 0, roll: 0 }, null, null];
    const placing = bar.parentElement.querySelector('[data-act="place"]');

    const propose = (hit) => {
        const { size_m: size } = slots[held];
        const [width, depth, height] = turned(way, size).map(Math.abs);
        const cabinets = wall.cabinets();
        const to = hit && goal(hit, cabinets.find(({ id }) => id === hit.id)?.box, [width, depth]);
        if (!to) {
            return null;
        }
        const [x, y] = to.at;
        const flat = { min: [x - width / 2, y - depth / 2, 0], max: [x + width / 2, y + depth / 2, height] };
        const standing = wall.standing();
        const by = snap(flat, cabinets.map((cabinet) => cabinet.box), standing, wall.grid(), to.reach);
        const box = moved(flat, [...by, restingHeight(moved(flat, by), standing)]);
        // The project turns a cabinet about the middle of its foot. When it lies, that is beside the middle of its box.
        const lean = turned(way, [0, 0, size[2] / 2]);
        const at = [x + by[0] - lean[0], y + by[1] - lean[1], box.min[2] + height / 2 - lean[2]];

        return { device: slots[held], ...way, box, at, free: !meet(box, room.body()) };
    };
    const choose = (index) => {
        held = index;
        [...bar.children].forEach((slot, number) => slot.setAttribute('aria-pressed', number === held));
        bar.dataset.held = slots[held] ? `${slots[held].name}, ${slots[held].weight_kg} kg` : EMPTY;
        placing.textContent = slots[held] ? 'Place' : 'Select';
        room.refresh();
    };
    const fill = (devices) => {
        slots = [...devices.slice(0, SLOTS), null];
        bar.replaceChildren(...slots.map((device, index) => {
            const picture = Object.assign(document.createElement('canvas'), { width: 96, height: 96 });
            const slot = Object.assign(document.createElement('button'), { type: 'button', title: device?.name ?? EMPTY });
            slot.append(picture, device ? index + 1 : 0);
            slot.addEventListener('click', () => {
                choose(index);
                room.resume();
            });
            if (device) {
                // Without its model the number and the title tell enough.
                room.portrait(device, picture).catch(() => {});
            }

            return slot;
        }));
    };
    const take = (device) => {
        const known = slots.indexOf(device);
        // The empty hand stays empty, then the last device makes room.
        const into = Math.min(held, slots.length - 2);
        if (known < 0) {
            fill(slots.slice(0, -1).with(into, device));
        }
        choose(known < 0 ? into : known);
    };
    const doing = {
        place: () => (slots[held] ? place?.free && acts.put(slots[held], place) : acts.select(target)),
        remove: () => target !== null && acts.remove(target),
        take: () => target !== null && take(wall.kind(target)),
        turn: () => { way = { ...way, yaw: (way.yaw + 90) % 360 }; },
        /** Over to the right as the person sees it, or with -1 to the left. Turned to the side before, it comes onto its back or its front. */
        tip: (step = 1) => { way = tipped(way, room.right().map((value) => value * step)); },
        next(step) {
            if (slots[held] || !acts.lift(-step)) {
                choose((held + step + slots.length) % slots.length);
            }
        },
        /** Key 0 comes as -1. */
        choose: (index) => index < slots.length && choose(index < 0 ? slots.length - 1 : index),
        low: () => room.duck('crouch'),
    };

    return {
        start(devices) {
            fill(devices);
            choose(slots.length - 1);
        },
        take(device) {
            take(device);
            room.resume();
        },
        /** Before every picture. */
        look() {
            const hit = room.ahead(REACH_M);
            target = hit?.id ?? null;
            // Who hangs on an edge has no hand free.
            place = slots[held] && room.free() ? propose(hit) : null;
            room.offer(place, slots[held] && target);
        },
        /** Does what is asked for, and returns whether that is a matter of the hands. */
        press(what, value) {
            // With the empty hand these two are for the selected item, as beside a walk.
            const isMine = what in doing && (slots[held] !== null || !['turn', 'tip'].includes(what));
            if (isMine) {
                doing[what](value);
                room.refresh();
            }

            return isMine;
        },
    };
}
