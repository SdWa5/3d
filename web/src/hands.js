/**
 * Placing and removing with the eyes of the person, as in games that are built of blocks.
 *
 * What the hand holds is shown see-through where it would stand: on the floor or the top one looks at, beside or in front of a
 * cabinet one looks at from there, and on top of it when one looks at the upper third of its side. The last slot is the empty
 * hand, with which nothing is drawn over the view. It selects what stands there already, to turn, tip or lift it.
 *
 * An item of the wall is moved the same way: it leaves its place, the hand holds it, and it is put down elsewhere. One that
 * hangs stays as far ahead as it was taken, also upwards, and so does one that stands while no place for it is in sight.
 */
import { apart, moved, restingHeight, snap } from './drag.js';
import { around, tipped, turned } from './lying.js';

const REACH_M = 8;
/** Half a step of the grid, so there is always a line near. */
const CLOSE_M = 0.125;
/** On top of a cabinet its edges and its middle come before the grid. */
const TOP_M = 0.5;
/** The heights at which something can hang, unless it is level with something else. */
const LEVEL_M = 0.05;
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

/** How much higher a box that hangs goes: back to where it was, level with another one, below or above it, or to the next step for its foot. */
function level({ min, max }, others, foot, before) {
    const ways = [before - min[2], ...others.flatMap((other) => [
        other.min[2] - min[2], other.max[2] - max[2], other.min[2] - max[2], other.max[2] - min[2],
    ])];
    const [near] = ways.filter((way) => Math.abs(way) <= CLOSE_M).sort((a, b) => Math.abs(a) - Math.abs(b));

    return Math.max(near ?? Math.round(foot / LEVEL_M) * LEVEL_M - foot, -min[2]);
}

/**
 * @param {HTMLElement} bar holds the slots
 * @param {{cabinets: () => object[], hangs: (id: string) => boolean, grid: () => boolean, kind: (id: string) => object, way: (id: string) => object}} wall
 *     `way` tells how an item lies
 * @param {{put: (device: object, place: object) => void, move: (id: string, place: object) => boolean, remove: (id: string) => void, select: (id: ?string, stays: ?boolean) => void, lift: (steps: number, isHeld: ?boolean) => boolean, isLocked: () => boolean}} acts
 *     `move` returns whether it was begun, `lift` whether the selected item can go up and down, and `isLocked` whether
 *     nothing can be changed
 */
export function createHands(bar, room, wall, acts) {
    /** The devices within reach, and null for the empty hand behind them. */
    let slots = [];
    let [held, way, target, place, met] = [0, { yaw: 0, pitch: 0, roll: 0 }, null, null, null];
    /** The item that is carried: which one of which wall, how far ahead, and how much beside there its middle is. */
    let carried = null;
    /** Whether neighbours and grid are left alone. */
    let isLoose = false;
    const button = (what) => bar.parentElement.querySelector(`[data-act="${what}"]`);
    /** What the hand holds, or nothing. */
    const thing = () => carried?.device ?? slots[held];

    /** The boxes something can be put on or beside. What stands on the carried item falls once that is put down elsewhere. */
    const others = () => {
        const boxes = wall.cabinets().map(({ id, box }) => ({ ...box, id }));

        return carried ? apart(carried.box, boxes.filter(({ id }) => id !== carried.id)) : boxes;
    };
    const propose = (hit, boxes) => {
        const { size_m: size } = thing();
        const [width, depth, height] = around(way, size);
        const hangs = carried !== null && wall.hangs(carried.id);
        const to = (hit && !hangs && goal(hit, boxes.find(({ id }) => id === hit.id), [width, depth]))
            // What hangs, and what nobody looks at a place for, goes along with the view.
            || (carried && { at: room.gaze(carried.far).map((value, axis) => value + carried.beside[axis]), reach: [CLOSE_M, CLOSE_M] });
        if (!to) {
            return null;
        }
        const [x, y, z] = to.at;
        const low = hangs ? z - height / 2 : 0;
        const flat = { min: [x - width / 2, y - depth / 2, low], max: [x + width / 2, y + depth / 2, low + height] };
        const standing = hangs ? [] : boxes.filter(({ id }) => !wall.hangs(id));
        const by = isLoose ? [0, 0] : snap(flat, boxes, standing, wall.grid(), to.reach);
        // The project turns a cabinet about the middle of its foot. When it lies, that is beside the middle of its box.
        const lean = turned(way, [0, 0, size[2] / 2]);
        const up = hangs
            ? (isLoose ? Math.max(0, -low) : level(flat, boxes, z - lean[2], carried.box.min[2]))
            : restingHeight(moved(flat, by), standing);
        const box = moved(flat, [...by, up]);
        const at = [x + by[0] - lean[0], y + by[1] - lean[1], box.min[2] + height / 2 - lean[2]];

        return { device: thing(), ...way, box, at, stretch: carried?.stretch ?? 1, free: !meet(box, room.body()) };
    };
    const tell = () => {
        const { name, weight_kg } = thing() ?? {};
        [...bar.children].forEach((slot, number) => slot.setAttribute('aria-pressed', number === held));
        bar.dataset.held = name ? `${name}, ${weight_kg} kg${carried ? ', moving' : ''}` : EMPTY;
        button('place').disabled = !name;
        button('move').textContent = carried ? 'Put back' : 'Move';
        room.refresh();
    };
    /** Takes an item of the wall into the hand. It keeps how it lies. */
    const carry = (id) => {
        const { box, size_m, packed, stretch } = wall.cabinets().find((cabinet) => cabinet.id === id);
        const eyes = room.gaze(0);
        const far = Math.hypot(...met.map((value, axis) => value - eyes[axis]));
        const at = room.gaze(far);
        const beside = at.map((value, axis) => (box.min[axis] + box.max[axis]) / 2 - value);
        carried = { id, box, far, beside, stretch, device: { ...wall.kind(id), size_m, packed }, wall: wall.cabinets() };
        way = wall.way(id);
        room.take(id, true);
        carried.stays = acts.select(id, true);
        tell();
    };
    /** Nothing is carried any more. An item that was not selected before is not afterwards, so the wheel is for the slots again. */
    const letGo = () => {
        carried.stays || acts.select(null);
        carried = null;
        tell();
    };
    const putBack = () => {
        if (carried) {
            room.take(carried.id, false);
            letGo();
        }
    };
    const choose = (index) => {
        putBack();
        held = index;
        tell();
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
    /** Also how it lies, when it is taken from the wall. */
    const take = (device, lies = way) => {
        way = lies;
        const known = slots.indexOf(device);
        // The empty hand stays empty, then the last device makes room.
        const into = Math.min(held, slots.length - 2);
        if (known < 0) {
            fill(slots.slice(0, -1).with(into, device));
        }
        choose(known < 0 ? into : known);
    };
    const doing = {
        place() {
            if (carried) {
                if (place?.free && acts.move(carried.id, place)) {
                    letGo();
                }
            } else if (slots[held]) {
                place?.free && acts.put(slots[held], place);
            } else {
                acts.select(target);
            }
        },
        /** A finger selects whatever the hand holds, and has the empty hand from then on. */
        select() {
            if (!thing()) {
                acts.select(target);
                return;
            }
            choose(slots.length - 1);
            target !== null && acts.select(target, true);
        },
        move() {
            if (carried) {
                putBack();
            } else if (target !== null && !acts.isLocked()) {
                carry(target);
            }
        },
        /** What is carried goes back, and nothing is removed. */
        remove: () => (carried ? putBack() : target !== null && acts.remove(target)),
        take: () => target !== null && !acts.isLocked() && take(wall.kind(target), wall.way(target)),
        loose: (wanted) => { isLoose = wanted; },
        turn: () => { way = { ...way, yaw: (way.yaw + 90) % 360 }; },
        /** Over to the right as the person sees it, or with -1 to the left. Turned to the side before, it comes onto its back or its front. */
        tip: (step = 1) => { way = tipped(way, room.right().map((value) => value * step)); },
        /** With an item in the hand that hangs this brings it closer, or further away. */
        next(step, isHeld) {
            if (carried) {
                carried.far = Math.min(REACH_M, Math.max(1, carried.far - step * CLOSE_M));
            } else if ((slots[held] || !acts.lift(-step, isHeld)) && !isHeld) {
                choose((held + step + slots.length) % slots.length);
            }
        },
        /** Key 0 comes as -1. */
        choose: (index) => index < slots.length && choose(index < 0 ? slots.length - 1 : index),
        low: (isHeld) => room.duck(isHeld ? 'lie' : 'crouch'),
    };

    return {
        start(devices) {
            isLoose = false;
            fill(devices);
            choose(slots.length - 1);
        },
        take(device) {
            take(device);
            room.resume();
        },
        /** The walk is over. */
        stop: putBack,
        /** Before every picture. */
        look() {
            if (carried && carried.wall !== wall.cabinets()) {
                // The wall has changed since, and with it the room. Somebody else can have removed the item.
                carried.wall = wall.cabinets();
                const now = carried.wall.find(({ id }) => id === carried.id);
                if (now) {
                    carried.box = now.box;
                    room.take(carried.id, true);
                } else {
                    carried = null;
                    tell();
                }
            }
            const boxes = others();
            const known = new Set(boxes.map(({ id }) => id));
            const hit = room.ahead(REACH_M, (id) => known.has(id));
            [target, met] = [hit?.id ?? null, hit?.point];
            // Who hangs on an edge has no hand free.
            place = thing() && room.free() ? propose(hit, boxes) : null;
            room.offer(place, thing() && target);
        },
        /** Does what is asked for, and returns whether that is a matter of the hands. A key or button can be held for longer. */
        press(what, value, isHeld) {
            // With the empty hand these two are for the selected item, as beside a walk.
            const isMine = what in doing && (thing() !== null || !['turn', 'tip'].includes(what));
            if (isMine) {
                doing[what](value, isHeld);
                room.refresh();
            }

            return isMine;
        },
    };
}
