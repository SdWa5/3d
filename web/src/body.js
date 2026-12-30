/**
 * How the person moves: walks, runs, jumps, falls, crouches, lies down, slides, hangs on edges and climbs onto them.
 *
 * It knows boxes only, neither page nor camera, so it is tried without a browser. Metres and seconds, Z up.
 */

/** Distance a body keeps, and the height it steps over. */
const BODY_M = 0.25;
const STEP_M = 0.2;
/** Lowest last. As fast as in most games, a real person walks half as fast. */
const POSTURES = [
    { name: 'stand', height: 1.75, eyes: 1.63, speed: 3 },
    { name: 'crouch', height: 1.1, eyes: 0.95, speed: 1.5 },
    { name: 'lie', height: 0.5, eyes: 0.35, speed: 0.75 },
];
const [STAND, CROUCH, LIE] = [0, 1, 2];
const RUNS = 2;
/** Speed is there and gone within this time. In the air it changes slowly. */
const GRIP_S = 0.1;
const AIR_S = 0.6;
const EYES_S = 0.15;
const JUMP_M = 1;
const FALL_M_S2 = 15;
/** A jump still counts this long after an edge, and this long before landing. */
const LATE_S = 0.12;
const EARLY_S = 0.15;
/** How far hands reach above the head and in front of the body. */
const REACH_M = 0.5;
const ARMS_M = 0.3;
/** Up to this height one swings over an edge, above it one hangs first, with the eyes just below the edge so that it is in view. */
const SWING_M = 1.3;
const HANG_M = 0.1;
const HANG_S = 0.25;
const ALONG_M_S = 1;
/** Who lets go does not catch the same edge again at once. */
const LOOSE_S = 0.4;
const SLIDE_M_S = 7;
const SLIDE_S = 0.8;
/** A longer picture is worked out in parts, so nobody runs through a thin cabinet. */
const PART_S = 1 / 60;

const JUMP_M_S = Math.sqrt(2 * FALL_M_S2 * JUMP_M);
/** The share of a change that has happened after some time, 95 % at its end. */
const share = (seconds, within) => 1 - Math.exp(-3 * seconds / within);
const smooth = (value) => value * value * (3 - 2 * value);
const dot = (a, b) => a.x * b.x + a.y * b.y;

/**
 * @param {{x: number, y: number, z: number}} place feet of the person, changed in place
 * @param {() => {min: {x: number, y: number, z: number}, max: {x: number, y: number, z: number}}[]} boxes
 */
export function createBody(place, boxes) {
    let wished, posture, pace, rise, air, asked, pressed, ran, slide, loose, hold, climb, eyes, lag, landed;
    const reset = () => {
        wished = posture = STAND;
        pace = { x: 0, y: 0 };
        [rise, air, asked, pressed, ran, slide, loose] = [0, 0, Infinity, false, false, 0, 0];
        [hold, climb, eyes, lag, landed] = [null, null, POSTURES[STAND].eyes, 0, 0];
    };
    reset();

    const over = (x, y, margin = BODY_M) => boxes()
        .filter(({ min, max }) => x > min.x - margin && x < max.x + margin && y > min.y - margin && y < max.y + margin);
    const fits = (x, y, z, height) => !over(x, y).some(({ min, max }) => min.z < z + height && max.z > z + STEP_M);
    /** The floor or the top of a cabinet, whatever carries. */
    const ground = (at = place) => Math.max(0, ...over(at.x, at.y).map(({ max }) => max.z).filter((top) => top <= place.z + STEP_M));
    /** The highest posture that has room, from the wished one down. */
    const roomFor = (x, y, z) => {
        const found = POSTURES.findIndex(({ height }, index) => index >= wished && fits(x, y, z, height));

        return found < 0 ? LIE : found;
    };

    /** The edge that hands reach in a direction, and the place behind it. */
    const edge = (towards) => {
        const at = { x: place.x + towards.x * (BODY_M + ARMS_M), y: place.y + towards.y * (BODY_M + ARMS_M) };

        return over(at.x, at.y, 0)
            .filter(({ max }) => max.z > place.z + STEP_M && max.z <= place.z + POSTURES[STAND].height + REACH_M)
            .sort((a, b) => b.max.z - a.max.z)
            .map(({ min, max }) => {
                const gap = { x: Math.max(min.x - place.x, place.x - max.x, 0), y: Math.max(min.y - place.y, place.y - max.y, 0) };
                const axis = gap.x > gap.y ? 'x' : 'y';
                const sign = place[axis] < min[axis] ? 1 : -1;
                const into = { x: 0, y: 0, [axis]: sign };
                const far = gap[axis] + Math.min((max[axis] - min[axis]) / 2, BODY_M + 0.1);

                return { top: max.z, gap: gap[axis], into, to: { x: place.x + into.x * far, y: place.y + into.y * far, z: max.z } };
            })
            // Room to lie behind it, and nothing above the own head on the way up.
            .find(({ top, gap, to }) => gap > 0
                && fits(to.x, to.y, top, POSTURES[LIE].height)
                && fits(place.x, place.y, place.z, top - place.z + POSTURES[LIE].height)) ?? null;
    };

    /** Up again as far as there is room, out of a slide as well. */
    const stand = () => {
        [wished, slide] = [STAND, 0];
    };

    const climbOnto = ({ into, to }) => {
        hold = null;
        posture = roomFor(to.x, to.y, to.z);
        climb = { from: { x: place.x, y: place.y, z: place.z }, eyes, into, to, done: 0, takes: 0.15 + (to.z - place.z) / 4 };
    };
    const climbing = (seconds) => {
        climb.done += seconds / climb.takes;
        const up = smooth(Math.min(1, climb.done / 0.7));
        const on = smooth(Math.min(1, Math.max(0, climb.done - 0.5) / 0.5));
        place.z = climb.from.z + (climb.to.z - climb.from.z) * up;
        place.x = climb.from.x + (climb.to.x - climb.from.x) * on;
        place.y = climb.from.y + (climb.to.y - climb.from.y) * on;
        eyes = climb.eyes + (POSTURES[posture].eyes - climb.eyes) * up;
        if (climb.done >= 1) {
            pace = { x: climb.into.x * POSTURES[CROUCH].speed, y: climb.into.y * POSTURES[CROUCH].speed };
            [climb, rise, air, asked] = [null, 0, 0, Infinity];
        }
    };

    const letGo = () => {
        [hold, loose, rise, air] = [null, LOOSE_S, 0, LATE_S];
    };
    const hanging = (seconds, direction, facing) => {
        const found = edge(hold.into);
        if (found === null || Math.abs(found.top - hold.top) > STEP_M) {
            return letGo();
        }
        hold.top = found.top;
        const rest = Math.max(ground(), found.top - POSTURES[STAND].eyes - HANG_M);
        place.z += (rest - place.z) * share(seconds, EYES_S);
        const [ahead, along] = [dot(direction, hold.into), { x: -hold.into.y, y: hold.into.x }];
        const by = dot(direction, along) * ALONG_M_S * seconds;
        const beside = { x: place.x + along.x * by, y: place.y + along.y * by };
        if (by !== 0 && fits(beside.x, beside.y, place.z, POSTURES[STAND].height)) {
            const former = { x: place.x, y: place.y };
            Object.assign(place, beside);
            const next = edge(hold.into);
            if (next === null || Math.abs(next.top - hold.top) > STEP_M) {
                Object.assign(place, former);
            }
        }
        hold.pulls = ahead > 0.5 ? hold.pulls + seconds : 0;
        if (asked === 0 && dot(facing, hold.into) < -0.3) {
            // Away from the wall, for who has turned around.
            letGo();
            [rise, asked] = [JUMP_M_S, Infinity];
            pace = { x: facing.x * POSTURES[STAND].speed * 1.5, y: facing.y * POSTURES[STAND].speed * 1.5 };
        } else if (asked === 0 || hold.pulls > HANG_S) {
            asked = Infinity;
            climbOnto(edge(hold.into) ?? found);
        } else if (ahead < -0.5) {
            letGo();
        }
    };

    const moving = (seconds, direction, runs) => {
        // Who stands inside a cabinet may leave it.
        const stuck = !fits(place.x, place.y, place.z, POSTURES[LIE].height);
        const wants = direction.x !== 0 || direction.y !== 0;
        // Who starts to run stands up. Who goes down while running stays down, or runs on after the slide.
        const running = runs && wants;
        if (running && !ran) {
            stand();
        }
        ran = running;
        posture = roomFor(place.x, place.y, place.z);
        const { height, speed } = POSTURES[posture];
        const stands = air === 0;

        if (slide > 0) {
            slide = stands ? slide - seconds : 0;
            const [now, left] = [Math.hypot(pace.x, pace.y), Math.max(0, slide) / SLIDE_S];
            const fast = (POSTURES[CROUCH].speed + (SLIDE_M_S - POSTURES[CROUCH].speed) * left) / Math.max(0.01, now);
            slide = now < POSTURES[CROUCH].speed ? 0 : slide;
            pace = { x: pace.x * fast, y: pace.y * fast };
            if (slide <= 0 && running && wished === CROUCH) {
                stand();
            }
        } else if (stands || wants) {
            const top = speed * (runs && posture === STAND ? RUNS : 1);
            const now = share(seconds, stands ? GRIP_S : AIR_S);
            pace.x += (direction.x * top - pace.x) * now;
            pace.y += (direction.y * top - pace.y) * now;
        }
        // At a wall one slides along, and crouched nobody walks off an edge.
        const careful = wished === CROUCH && stands && slide === 0;
        for (const axis of ['x', 'y']) {
            const next = { x: place.x, y: place.y, [axis]: place[axis] + pace[axis] * seconds };
            if (stuck || (fits(next.x, next.y, place.z, height) && !(careful && ground(next) < place.z - STEP_M))) {
                place[axis] = next[axis];
            } else {
                pace[axis] = 0;
            }
        }

        if (asked < EARLY_S && air < LATE_S) {
            [rise, air, asked, slide] = [JUMP_M_S, LATE_S, Infinity, 0];
            wished = STAND;
        }
        const floor = ground();
        const falls = rise > 0 || place.z > floor;
        const z = falls ? place.z + rise * seconds - FALL_M_S2 * seconds * seconds / 2 : place.z;
        rise -= falls ? FALL_M_S2 * seconds : 0;
        if (z <= floor && rise <= 0) {
            landed = Math.max(landed, -rise);
            // A step is taken at once, the eyes follow.
            lag -= Math.max(0, floor - place.z);
            [place.z, rise, air] = [floor, 0, 0];
        } else {
            air += seconds;
            if (stuck || fits(place.x, place.y, z, height)) {
                place.z = z;
            } else {
                rise = Math.min(rise, 0);
            }
        }
        if (air > 0 && loose === 0 && wants && !stuck) {
            const found = edge(direction);
            if (found && dot(direction, found.into) > 0.3) {
                if (found.top - place.z <= SWING_M) {
                    climbOnto(found);
                } else if (rise <= 1) {
                    hold = { top: found.top, into: found.into, pulls: 0 };
                    [rise, slide, wished, posture] = [0, 0, STAND, STAND];
                    pace = { x: 0, y: 0 };
                }
            }
        }
    };

    const part = (seconds, direction, facing, { runs, jumps }) => {
        // A key that stays down jumps again and again, but climbs only when it is pressed anew.
        asked = jumps && (!pressed || (hold === null && climb === null)) ? 0 : asked + seconds;
        pressed = jumps;
        loose = Math.max(0, loose - seconds);
        lag *= 1 - share(seconds, EYES_S);
        if (climb) {
            climbing(seconds);
        } else if (hold) {
            hanging(seconds, direction, facing);
        } else {
            moving(seconds, direction, runs);
        }
        if (!climb) {
            eyes += (POSTURES[posture].eyes - eyes) * share(seconds, EYES_S);
        }
    };

    return {
        /**
         * One picture further.
         *
         * @param {{side: number, ahead: number, turn: number, runs: boolean, jumps: boolean}} wish `turn` in radians from +Y to +X
         */
        move(seconds, wish) {
            const [sine, cosine, length] = [Math.sin(wish.turn), Math.cos(wish.turn), Math.max(1, Math.hypot(wish.side, wish.ahead))];
            const direction = {
                x: (wish.side * cosine + wish.ahead * sine) / length,
                y: (wish.ahead * cosine - wish.side * sine) / length,
            };
            landed = 0;
            const before = [place.x, place.y, place.z, eyes + lag];
            const parts = Math.max(1, Math.ceil(seconds / PART_S));
            for (let index = 0; index < parts; index += 1) {
                part(seconds / parts, direction, { x: sine, y: cosine }, wish);
            }

            return {
                eyes: eyes + lag,
                speed: Math.hypot(pace.x, pace.y),
                /** How fast the feet met the ground in this picture. */
                landed,
                doing: climb ? 'climb' : hold ? 'hang' : air > 0 ? 'fall' : slide > 0 ? 'slide' : POSTURES[posture].name,
                still: !climb && (hold !== null || air === 0)
                    && [place.x, place.y, place.z, eyes + lag].every((value, index) => Math.abs(value - before[index]) < 1e-5),
            };
        },
        /** Down to a posture, or up again when it is there already. While hanging it lets go, while running it slides. Running stands up. */
        low(name) {
            const to = POSTURES.findIndex((one) => one.name === name);
            if (hold) {
                letGo();
            } else if (!climb && wished === to) {
                stand();
            } else if (!climb) {
                wished = to;
                const now = Math.hypot(pace.x, pace.y);
                if (wished === CROUCH && air === 0 && now > POSTURES[STAND].speed * 1.5) {
                    slide = SLIDE_S;
                    pace = { x: pace.x * SLIDE_M_S / now, y: pace.y * SLIDE_M_S / now };
                }
            }
        },
        height: () => POSTURES[posture].height,
        /** Whether the hands are free. */
        free: () => hold === null && climb === null,
        /** Puts the feet on what is below. */
        drop() {
            place.z = ground();
        },
        reset,
    };
}
