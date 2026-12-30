/**
 * Walking through the room with the eyes of the person for scale.
 *
 * The arrow keys and W A S D walk, the mouse and I J K L look, Shift runs, Space jumps and Escape ends. C crouches and X lies
 * down, pressed once and not held, because a notebook turns its touchpad off while a letter is held. It does not with an arrow
 * key, so there the arrow keys go with the touchpad. On a touch screen a finger on the left half of the room walks and runs
 * when it goes further, one on the right half looks, and a tap there jumps. A mouse that is not caught looks while its button
 * is held. What the body does with it stands in body.js.
 *
 * On a game pad the left stick walks and the right one looks. Pushed ahead twice the left one runs, as in Minecraft, and pressed
 * in as well, which not every browser tells of every pad. A jumps and B crouches, or lies down when it is held. See pad.js.
 *
 * What the mouse, the wheel and the other keys ask for is done elsewhere, see person.js and hands.js.
 */
import * as THREE from 'three';
import { opened } from './angle.js';
import { createBody } from './body.js';
import { ask, wish } from './keys.js';
import { buzz } from './pad.js';

const LOOK_RAD_S = 2;
/** Of the right stick at its rim, across and up. Half way there it is a quarter, to aim well. */
const PAD_RAD_S = [3.2, 2.2];
/** Two pushes ahead that begin within this time run, and a second press of the mouse within it belongs to a double click. */
const TWICE_MS = 500;
const RADIANS_PER_PIXEL = 0.003;
/** A finger this far from where it went down walks at full speed, and half as far again it runs. */
const STICK_PX = 60;
/** How much wider the view gets from walking to the fastest slide. */
const WIDER_DEG = 9;
/** How far a step sways the view, and the length of two steps. */
const SWAY_M = 0.018;
const STRIDE_M = 1.6;
/** How far a slide tilts the view. */
const TILT_RAD = 0.05;
const WALKS = {
    ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
    KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0],
};
const LOWER = { KeyC: 'crouch', KeyX: 'lie' };
const LOOKS = { KeyI: [0, 1], KeyK: [0, -1], KeyJ: [-1, 0], KeyL: [1, 0] };
/** Of the mouse, by number. */
const BUTTONS = ['remove', 'take', 'place'];
/** Where a cabinet is while somebody carries it: below everything, so nobody sees it or bumps into it. */
export const GONE_M = -1000;
/** One notch of a mouse wheel is at least this much, on a touchpad it adds up. */
const WHEEL_PX = 40;

const sum = (pairs) => pairs.reduce(([x, y], [dx, dy]) => [x + dx, y + dy], [0, 0]);

/**
 * @param {{figure: THREE.Object3D, wall: THREE.Group, draw: () => void, end: () => void, act: (what: string, value?: number) => void}} room
 * @param {{walk: number, speed: number, turned: boolean}} settings the view in degrees as `opened` takes it, how fast one looks
 *     around, and whether up looks down
 */
export function createWalk(canvas, { figure, wall, draw, end, act }, settings) {
    const camera = new THREE.PerspectiveCamera(settings.walk, 1, 0.05, 200);
    camera.up.set(0, 0, 1);
    const place = figure.position;
    const keys = new Set();
    const pointers = new Map();
    const body = createBody(place, () => wall.children.filter(({ position }) => position.z !== GONE_M).map(({ userData }) => userData.box));
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    let [turn, nod, before, frame, runs] = [0, 0, 0, 0, false];
    /** What the view gets from the body: height of the eyes, sway of the steps, dip of a landing with its speed, tilt. */
    let [eyes, walked, sway, dip, dips, tilt, was] = [0, 0, 0, 0, 0, 0, 'stand'];
    let listening = null;
    /** When the walk began, whether it waits while the mouse is free, and how far the wheel has turned. */
    let [began, paused, rolled] = [0, false, 0];
    /** The sticks of a game pad, and whether the left one was pressed to run. */
    let [left, right, dash] = [[0, 0], [0, 0], false];
    /** When the stick was last pushed ahead, and whether it has rested since. */
    let [pushed, rested] = [-TWICE_MS, true];

    const aim = () => {
        const side = Math.cos(walked) * sway / 2;
        const x = place.x + Math.cos(turn) * side;
        const y = place.y - Math.sin(turn) * side;
        const z = place.z + eyes + dip + Math.sin(2 * walked) * sway;
        camera.position.set(x, y, z);
        camera.lookAt(x + Math.sin(turn) * Math.cos(nod), y + Math.cos(turn) * Math.cos(nod), z + Math.sin(nod));
        camera.rotateZ(tilt);
        draw();
    };
    const look = (right, up) => {
        turn += right * settings.speed;
        nod = THREE.MathUtils.clamp(nod + up * settings.speed * (settings.turned ? -1 : 1), -1.4, 1.4);
    };
    /** Lets the view follow the body: wider when fast, a sway at each step, a dip when feet or hands take the weight. Returns whether it rests. */
    const follow = (seconds, { eyes: height, speed, landed, doing }) => {
        const soon = 1 - Math.exp(-seconds * 12);
        const steps = !['fall', 'slide', 'hang', 'climb'].includes(doing) && speed > 0.3;
        const lively = calm.matches ? 0 : 1;
        const wide = opened(settings.walk, camera.aspect) + lively * WIDER_DEG * THREE.MathUtils.clamp((speed - 3) / 4, 0, 1);
        const weight = doing === 'hang' && was !== 'hang' ? 5 : landed > 3 ? landed : 0;
        [eyes, was] = [height, doing];
        walked += speed * seconds * Math.PI / STRIDE_M;
        sway += ((steps ? lively * SWAY_M * Math.min(2, speed / 3) : 0) - sway) * soon;
        tilt += ((doing === 'slide' ? lively * TILT_RAD : 0) - tilt) * soon;
        dips -= lively * weight * 0.25;
        // A spring that comes to rest without swinging.
        for (let part = 0; part < 4; part += 1) {
            dips -= (dip * 196 + dips * 28) * seconds / 4;
            dip += dips * seconds / 4;
        }
        if (Math.abs(wide - camera.fov) > 0.01) {
            camera.fov += (wide - camera.fov) * soon;
            camera.updateProjectionMatrix();
        }
        if (weight >= 5) {
            buzz(Math.min(40, weight * 4));
        }

        return Math.abs(wide - camera.fov) <= 0.01 && sway < 1e-4 && tilt < 1e-3 && Math.abs(dip) + Math.abs(dips) < 1e-3;
    };
    const pressed = (table) => [...keys].map((key) => table[key] ?? [0, 0]);
    const thumbs = () => [...pointers.values()].filter(({ walks }) => walks).map(({ x, y }) => [x / STICK_PX, -y / STICK_PX]);

    const step = (now) => {
        const seconds = Math.min(0.1, (now - before) / 1000);
        before = now;
        look(...sum(pressed(LOOKS)).map((value) => value * LOOK_RAD_S * seconds));
        look(...right.map((value, axis) => value * Math.abs(value) * PAD_RAD_S[axis] * seconds));

        const [side, ahead] = sum([...pressed(WALKS), ...thumbs(), left]);
        const moved = body.move(seconds, {
            side, ahead, turn,
            runs: runs || dash || Math.hypot(side, ahead) > 1.5,
            jumps: keys.delete('tap') || keys.has('Space'),
        });
        const rests = follow(seconds, moved) && moved.still && keys.size === 0 && [side, ahead, ...right].every((value) => value === 0);
        canvas.dataset.doing = moved.doing;
        aim();
        frame = listening && !rests ? requestAnimationFrame(step) : 0;
    };
    const go = () => {
        if (frame === 0) {
            before = performance.now();
            frame = requestAnimationFrame(step);
        }
    };

    const duck = (name) => {
        body.low(name);
        go();
    };

    /** Catches the mouse. Refused, for example right after Escape, it stays visible and looks while its button is held. */
    const grab = () => {
        paused = false;
        canvas.focus();
        // Granted after the walk is over, it goes at once.
        Promise.resolve(canvas.requestPointerLock()).then(() => listening ?? document.exitPointerLock(), () => {});
    };
    const still = (event) => event.preventDefault();
    /** Whether a double click began the walk with its first press. The second one must not remove what stands ahead. */
    const doubled = ({ timeStamp }) => timeStamp - began < TWICE_MS;

    const listeners = [
        // Before everything else on the page, so that no key means two things while somebody walks.
        [document, 'keydown', (event) => {
            if (paused) {
                if (event.code === 'Escape') {
                    end();
                }

                return;
            }
            runs = event.shiftKey;
            const what = wish(event);
            const isShortcut = event.ctrlKey || event.metaKey;
            // Those of the browser stay with it, such as F5 and F11, and a field keeps what is typed into it.
            if (!what && (isShortcut || /^F\d+$/.test(event.code) || event.target.matches('input, select'))) {
                return;
            }
            event.stopPropagation();
            event.preventDefault();
            if (event.code === 'Escape') {
                end();
            } else if (event.key === 'Alt') {
                act('loose', true);
            } else if (isShortcut) {
                act(what);
            } else if (event.code in LOWER) {
                if (!event.repeat) {
                    duck(LOWER[event.code]);
                }
            } else if (event.code in WALKS || event.code in LOOKS || event.code === 'Space') {
                keys.add(event.code);
                if (event.code === 'Space' && !event.repeat) {
                    // Released again before the next picture it still jumps.
                    keys.add('tap');
                }
                go();
            } else if (/^Digit\d$/.test(event.code)) {
                event.repeat || act('choose', event.code.at(-1) - 1);
            } else {
                // Beside the arrow keys, for who has no mouse.
                ask(event, event.code === 'Enter' ? 'place' : what, act);
            }
        }],
        [document, 'keyup', (event) => {
            runs = event.shiftKey;
            keys.delete(event.code);
            if (event.key === 'Alt') {
                // Firefox opens its menu else.
                event.preventDefault();
                act('loose', false);
            }
        }],
        [canvas, 'blur', () => {
            keys.clear();
            act('loose', false);
        }],
        [document, 'pointerlockchange', () => document.pointerLockElement ?? (paused || end())],
        [canvas, 'contextmenu', still],
        [canvas, 'paste', still],
        [canvas, 'beforeinput', still],
        // Not pointerdown, which stays away while another button is held.
        [canvas, 'mousedown', (event) => {
            event.preventDefault();
            if (document.pointerLockElement !== canvas) {
                grab();
            } else if (!doubled(event)) {
                act(BUTTONS[event.button]);
            }
        }],
        [canvas, 'wheel', (event) => {
            event.preventDefault();
            rolled += event.deltaY;
            if (Math.abs(rolled) >= WHEEL_PX) {
                act('next', Math.sign(rolled));
                rolled = 0;
            }
        }],
        [canvas, 'pointerdown', (event) => {
            const { left, width } = canvas.getBoundingClientRect();
            const touches = event.pointerType === 'touch';
            if (touches) {
                // Else a tap comes a second time, as a mouse.
                event.preventDefault();
            } else if (document.pointerLockElement === canvas || doubled(event)) {
                return;
            }
            pointers.set(event.pointerId, { touches, walks: touches && event.clientX < left + width / 2, x: 0, y: 0, last: event });
            canvas.setPointerCapture(event.pointerId);
        }],
        [canvas, 'pointermove', (event) => {
            const pointer = pointers.get(event.pointerId);
            // Not every browser says how far a finger has moved, so that is counted here. A caught mouse stands still.
            const by = pointer && document.pointerLockElement !== canvas
                ? [event.clientX - pointer.last.clientX, event.clientY - pointer.last.clientY]
                : [event.movementX, event.movementY];
            if (pointer) {
                Object.assign(pointer, { x: pointer.x + by[0], y: pointer.y + by[1], last: event });
            }
            if (pointer?.walks) {
                go();
            } else if (pointer || document.pointerLockElement === canvas) {
                look(by[0] * RADIANS_PER_PIXEL, -by[1] * RADIANS_PER_PIXEL);
                aim();
            }
        }],
        [canvas, 'lostpointercapture', ({ pointerId }) => {
            const pointer = pointers.get(pointerId);
            pointers.delete(pointerId);
            if (pointer?.touches && !pointer.walks && Math.hypot(pointer.x, pointer.y) < STICK_PX / 6) {
                keys.add('tap');
                go();
            }
        }],
    ];

    return {
        camera,
        start(towards) {
            listening = new AbortController();
            began = performance.now();
            listeners.forEach(([target, name, hear]) => target.addEventListener(name, hear, { signal: listening.signal, capture: true }));
            turn = Math.atan2(towards.x - place.x, towards.y - place.y);
            figure.visible = false;
            body.reset();
            follow(0, body.move(0, { side: 0, ahead: 0, turn, runs: false, jumps: false }));
            nod = Math.atan2(towards.z - place.z - eyes, Math.hypot(towards.x - place.x, towards.y - place.y));
            aim();
            if (matchMedia('(pointer: fine)').matches) {
                // Add-ons that give single letters a meaning, such as Vimium, leave them to what takes text.
                canvas.contentEditable = 'true';
                grab();
            }
        },
        /** Waits until `resume` or a press into the room, also when the mouse is let go. Returns whether somebody was walking. */
        pause() {
            const walks = listening !== null && !paused;
            paused ||= walks;
            keys.clear();

            return walks;
        },
        resume() {
            paused = false;
            if (listening && canvas.isContentEditable) {
                grab();
            }
        },
        stop() {
            listening?.abort();
            listening = null;
            [paused, rolled] = [false, 0];
            [left, right, dash] = [[0, 0], [0, 0], false];
            keys.clear();
            pointers.clear();
            // Whoever hung on an edge or jumped stands on what is below.
            body.reset();
            body.drop();
            figure.visible = true;
            canvas.contentEditable = 'inherit';
            canvas.blur();
            document.exitPointerLock?.();
        },
        /** Takes what a game pad does. */
        steer(pad) {
            if (paused) {
                [left, right] = [[0, 0], [0, 0]];

                return;
            }
            [left, right] = [pad.left, pad.right];
            const walks = left.some((value) => value !== 0);
            const again = walks && rested && left[1] > 0.7;
            const now = performance.now();
            dash = walks && (dash || pad.pressed.includes('LS') || (again && now - pushed < TWICE_MS));
            pushed = again ? now : pushed;
            rested = !walks || (rested && !again);
            if (pad.pressed.includes('A')) {
                keys.add('Space').add('tap');
            }
            if (pad.released.includes('A')) {
                keys.delete('Space');
            }
            if (pad.pressed.includes('B')) {
                duck('crouch');
            }
            if (pad.held.includes('B')) {
                duck('lie');
            }
            if (walks || right.some((value) => value !== 0) || keys.size > 0) {
                go();
            }
        },
        duck,
        height: body.height,
        /** Whether another picture comes by itself. */
        isMoving: () => frame !== 0,
        /** The direction in radians, from the back to the right, and what the body does. */
        bearing: () => [THREE.MathUtils.euclideanModulo(turn, 2 * Math.PI), was],
        free: body.free,
        set(changed) {
            settings = changed;
            camera.fov = opened(settings.walk, camera.aspect);
            camera.updateProjectionMatrix();
        },
        /** Puts the person on what is below, after the wall has changed. Who walks falls there. */
        land() {
            if (listening) {
                go();
            } else {
                body.drop();
            }
        },
    };
}
