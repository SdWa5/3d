/** People in the room: the one for scale, and everybody else in the lobby who walks. */
import * as THREE from 'three';
import { hueOf } from './lobby.js';

/** How long a figure takes to where it was seen next. A bit more than the server waits between two places. */
const GLIDE_MS = 240;
/** Further than this nobody comes in that time, so the figure is there at once. */
const LEAP_M = 4;
/** How far a body leans forward about its feet, how much of its height is left, and how far its feet are behind its eyes. */
const POSTURES = {
    stand: [0, 1, 0],
    crouch: [0.15, 0.63, 0],
    lie: [1.5, 1, 1.5],
    slide: [-1.1, 1, -0.9],
};
/** Half as thick as a body, which lies on the floor and not in it. */
const THICK_M = 0.2;

/** 1.75 m from the floor to the top of the head. */
export function createFigure(color) {
    const skin = new THREE.MeshStandardMaterial({ color });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(THICK_M, 1.05), skin);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14), skin);
    body.position.y = 0.725;
    head.position.y = 1.61;
    const figure = new THREE.Group().add(body, head);
    figure.rotation.x = Math.PI / 2;

    return figure;
}

/** Somebody else, with a visor that shows where they look. The group turns, and the one in it leans. */
function createWalker(place) {
    const body = createFigure(0xffffff);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.07), new THREE.MeshStandardMaterial({ color: 0x16161f }));
    visor.position.set(0, 0.1, 1.63);
    const walker = new THREE.Group().add(new THREE.Group().add(body, visor));
    walker.userData = { body, visor, hue: hueOf(place) };

    return walker;
}

/** Puts a walker to [across, back, up, turn, lean, height, behind]. */
function pose(walker, [x, y, z, turn, lean, tall, behind]) {
    const [body] = walker.children;
    walker.position.set(x - Math.sin(turn) * behind, y - Math.cos(turn) * behind, z);
    walker.rotation.z = -turn;
    body.rotation.x = -lean;
    body.scale.z = tall;
    body.position.z = THICK_M * Math.abs(Math.sin(lean));
}

/**
 * @param {THREE.Group} group gets the walkers
 * @param {(walker: THREE.Object3D) => void} clothe gives a new one what the style of the room wears
 * @param {() => void} draw is called after somebody has moved
 */
export function createCrowd(group, clothe, draw) {
    /** By place in the lobby: the figure, how it stands now, from where to where it goes, and since when. */
    const walkers = new Map();
    let frame = 0;

    const step = (time) => {
        let isMoving = false;
        walkers.forEach((one) => {
            const share = Math.min(1, Math.max(0, time - one.since) / GLIDE_MS);
            one.now = one.from.map((value, index) => value + (one.to[index] - value) * share);
            pose(one.walker, one.now);
            isMoving ||= share < 1;
        });
        frame = isMoving ? requestAnimationFrame(step) : 0;
        draw();
    };
    const remove = (place) => {
        if (walkers.has(place)) {
            group.remove(walkers.get(place).walker);
            walkers.delete(place);
        }
    };
    const move = (place, [x, y, z, turn, doing]) => {
        const to = [x, y, z, turn, ...(POSTURES[doing] ?? POSTURES.stand)];
        const known = walkers.get(place);
        const walker = known?.walker ?? createWalker(place);
        if (!known) {
            clothe(walker);
            group.add(walker);
        }
        const isNear = known && Math.hypot(x - known.now[0], y - known.now[1], z - known.now[2]) < LEAP_M;
        const from = isNear ? [...known.now] : to;
        // The shorter way round.
        from[3] = turn + THREE.MathUtils.euclideanModulo(from[3] - turn + Math.PI, 2 * Math.PI) - Math.PI;
        walkers.set(place, { walker, now: from, from, to, since: performance.now() });
    };

    return {
        /** @param {?Map<number, ?Array>} figures who has moved, as in Lobby::step of the server, or null when nobody is there any more */
        show(figures) {
            (figures ?? new Map([...walkers.keys()].map((place) => [place, null])))
                .forEach((at, place) => (at === null ? remove(place) : move(place, at)));
            frame ||= requestAnimationFrame(step);
        },
    };
}
