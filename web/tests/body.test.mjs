import assert from 'node:assert/strict';
import test from 'node:test';

import { createBody } from '../src/body.js';

const box = (x, y, z, width, depth, height) => ({
    min: { x: x - width / 2, y, z },
    max: { x: x + width / 2, y: y + depth, z: z + height },
});
const AHEAD = { side: 0, ahead: 1, turn: 0, runs: false, jumps: false };
const NOTHING = { ...AHEAD, ahead: 0 };

/** A person at the origin that looks along +Y, and what it does until a time is over or something is true. */
function person(boxes, at = { x: 0, y: 0, z: 0 }, pictures = 60) {
    const place = { ...at };
    const body = createBody(place, () => boxes);
    const seen = [];
    const go = (seconds, wish, until = () => false) => {
        let time = 0;
        for (; time < seconds - 1e-9; time += 1 / pictures) {
            seen.push({ ...body.move(1 / pictures, wish), z: place.z });
            if (until(seen.at(-1))) {
                break;
            }
        }

        return time;
    };

    return { place, body, seen, go };
}

test('speed is there within a tenth of a second and gone as fast', () => {
    const { seen, go } = person([]);
    go(0.1, AHEAD);
    assert.ok(seen.at(-1).speed > 2.8, `${seen.at(-1).speed}`);
    go(0.1, NOTHING);
    assert.ok(seen.at(-1).speed < 0.2, `${seen.at(-1).speed}`);
    go(0.4, NOTHING);
    assert.ok(seen.at(-1).still);
});

test('a jump is one metre high at any number of pictures per second', () => {
    for (const pictures of [15, 30, 60, 144]) {
        const { seen, go } = person([], undefined, pictures);
        go(1 / pictures, { ...NOTHING, jumps: true });
        go(1.2, NOTHING);
        const highest = Math.max(...seen.map(({ z }) => z));
        assert.ok(highest > 0.94 && highest < 1.01, `${pictures}: ${highest}`);
        assert.equal(seen.at(-1).z, 0);
    }
});

test('a jump counts shortly after an edge and shortly before landing', () => {
    const late = person([box(0, -1, 0, 2, 1.1, 1)], { x: 0, y: 0, z: 1 });
    late.go(1, AHEAD, ({ doing }) => doing === 'fall');
    late.go(0.08, AHEAD);
    late.go(0.02, { ...AHEAD, jumps: true });
    late.go(0.3, AHEAD);
    assert.ok(Math.max(...late.seen.slice(-18).map(({ z }) => z)) > 1.5, 'after the edge');

    const early = person([], { x: 0, y: 0, z: 1 });
    early.go(1, NOTHING, ({ z }) => z < 0.4);
    early.go(0.02, { ...NOTHING, jumps: true });
    early.go(0.4, NOTHING);
    assert.ok(early.seen.at(-1).z > 0.6, 'before landing');
});

test('who jumps at a stack hangs on its edge and climbs it, up to 3.2 m', () => {
    for (const [height, reached] of [[0.6, true], [1.2, true], [1.8, true], [2.4, true], [3.12, true], [3.2, true], [3.4, false]]) {
        const { place, seen, go } = person([box(0, 0.5, 0, 2, 1, height)]);
        go(0.3, AHEAD);
        go(0.02, { ...AHEAD, jumps: true });
        const time = go(2.5, AHEAD, ({ z, doing }) => z === height && doing === 'stand');
        assert.equal(place.z, reached ? height : 0, `${height}`);
        assert.equal(seen.some(({ doing }) => doing === 'hang'), reached && height > 2.3, `${height} hangs`);
        if (reached) {
            assert.ok(time < 1.7, `${height} takes ${time} s`);
            assert.ok(place.y > 0.5 && place.y < 1.5);
        }
    }
});

test('who hangs stays there, moves along, lets go or jumps off', () => {
    const wall = [box(0, 0.5, 0, 2, 1, 3)];
    const hang = () => {
        const one = person(wall);
        one.go(0.3, AHEAD);
        one.go(0.02, { ...AHEAD, jumps: true });
        one.go(1, AHEAD, ({ doing }) => doing === 'hang');
        one.go(0.5, NOTHING);
        assert.equal(one.seen.at(-1).doing, 'hang');

        return one;
    };
    const along = hang();
    along.go(3, { ...NOTHING, side: 1 });
    assert.equal(along.seen.at(-1).doing, 'hang');
    assert.ok(along.place.x > 0.9 && along.place.x < 1.3, `${along.place.x}`);

    const down = hang();
    down.body.low('crouch');
    down.go(1, NOTHING);
    assert.equal(down.place.z, 0);
    assert.equal(down.seen.at(-1).doing, 'stand');

    const back = hang();
    back.go(0.02, { ...NOTHING, turn: Math.PI, jumps: true });
    back.go(1.5, { ...NOTHING, turn: Math.PI });
    assert.ok(back.place.y < -1, `${back.place.y}`);

    const up = hang();
    up.go(0.02, { ...NOTHING, jumps: true });
    up.go(1.2, NOTHING);
    assert.equal(up.place.z, 3);
});

test('an edge without room behind it is left alone, and with little room one arrives lying', () => {
    for (const [room, doing] of [[0.4, 'stand'], [0.7, 'lie'], [1.3, 'crouch'], [1.9, 'stand']]) {
        const { place, seen, go } = person([box(0, 0.5, 0, 2, 2, 2), box(0, 0.5, 2 + room, 2, 2, 2)]);
        go(0.3, AHEAD);
        go(0.02, { ...AHEAD, jumps: true });
        go(1.6, AHEAD, ({ z, doing: now }) => z === 2 && now !== 'climb');
        go(0.5, NOTHING);
        assert.equal(seen.at(-1).doing, doing, `${room}`);
        assert.equal(place.z, room < 0.5 ? 0 : 2, `${room}`);
    }
});

test('nobody stands up under something low', () => {
    const { seen, body, go } = person([box(0, 1, 1.2, 2, 2, 0.5)]);
    go(1.5, AHEAD);
    assert.equal(seen.at(-1).doing, 'stand');
    body.low('crouch');
    go(1, AHEAD);
    body.low('crouch');
    go(0.2, NOTHING);
    assert.equal(seen.at(-1).doing, 'crouch');
    go(2.5, AHEAD);
    assert.equal(seen.at(-1).doing, 'stand');
});

test('crouched nobody falls off an edge, upright one does', () => {
    for (const [low, height] of [[true, 1], [false, 0]]) {
        const { place, body, go } = person([box(0, -0.5, 0, 1, 1, 1)], { x: 0, y: 0, z: 1 });
        if (low) {
            body.low('crouch');
        }
        go(1.5, { ...AHEAD, side: 0.4 });
        go(1, NOTHING);
        assert.equal(place.z, height);
        assert.equal(place.y < 0.76, low, `${place.y}`);
    }
});

test('crouching while running slides below something low', () => {
    const { place, seen, body, go } = person([box(0, 3, 1.2, 4, 0.6, 1)]);
    go(0.35, { ...AHEAD, runs: true });
    const from = place.y;
    body.low('crouch');
    const time = go(3, { ...AHEAD, runs: true }, ({ doing }) => doing !== 'slide');
    assert.ok(time > 0.7 && time < 0.85, `${time}`);
    assert.ok(place.y - from > 3 && place.y - from < 3.8, `${place.y - from}`);
    assert.ok(seen.every(({ z }) => z === 0));
});

test('who starts to run stands up from crouching and from lying', () => {
    for (const low of ['crouch', 'lie']) {
        const { body, seen, go } = person([]);
        body.low(low);
        go(0.5, AHEAD);
        assert.equal(seen.at(-1).doing, low);
        go(0.5, { ...NOTHING, runs: true });
        assert.equal(seen.at(-1).doing, low, 'the key alone does nothing');
        go(0.5, { ...AHEAD, runs: true });
        assert.equal(seen.at(-1).doing, 'stand');
        assert.ok(seen.at(-1).speed > 5.8, `${low}: ${seen.at(-1).speed}`);
    }
});

test('who still holds the key runs on after a slide, who let go of it stays crouched', () => {
    for (const [runs, doing] of [[true, 'stand'], [false, 'crouch']]) {
        const { body, seen, go } = person([]);
        go(0.5, { ...AHEAD, runs: true });
        body.low('crouch');
        go(0.4, { ...AHEAD, runs });
        assert.equal(seen.at(-1).doing, 'slide');
        go(1, { ...AHEAD, runs });
        assert.equal(seen.at(-1).doing, doing);
        assert.ok(runs ? seen.at(-1).speed > 5.8 : seen.at(-1).speed < 1.6, `${runs}: ${seen.at(-1).speed}`);
    }
});

test('who lies down while running stays down until the key is pressed anew', () => {
    const { body, seen, go } = person([]);
    go(0.5, { ...AHEAD, runs: true });
    body.low('lie');
    go(1, { ...AHEAD, runs: true });
    assert.equal(seen.at(-1).doing, 'lie');
    go(0.1, AHEAD);
    go(0.5, { ...AHEAD, runs: true });
    assert.equal(seen.at(-1).doing, 'stand');
});

test('a slide ends at once when crouching or running is pressed again', () => {
    for (const again of ['crouch', 'run']) {
        const { body, seen, go } = person([]);
        go(0.5, { ...AHEAD, runs: true });
        body.low('crouch');
        go(0.2, { ...AHEAD, runs: true });
        if (again === 'crouch') {
            body.low('crouch');
        } else {
            go(0.05, AHEAD);
        }
        go(0.1, { ...AHEAD, runs: true });
        assert.equal(seen.at(-1).doing, 'stand', again);
    }
});

test('under something low nobody runs, and stands up behind it', () => {
    const { place, body, seen, go } = person([box(0, 2, 0.8, 4, 2, 1)]);
    body.low('lie');
    go(6, AHEAD, () => place.y > 2.5);
    go(0.3, { ...AHEAD, runs: true });
    assert.equal(seen.at(-1).doing, 'lie');
    assert.ok(seen.at(-1).speed < 0.8, `${seen.at(-1).speed}`);
    go(6, { ...AHEAD, runs: true }, () => place.y > 5);
    assert.equal(seen.at(-1).doing, 'stand');
});

test('nobody runs through a thin cabinet at ten pictures per second', () => {
    const { place, body, go } = person([box(0, 2, 0, 4, 0.1, 3.5)], undefined, 10);
    go(0.5, { ...AHEAD, runs: true });
    body.low('crouch');
    go(1.5, { ...AHEAD, runs: true });
    assert.ok(place.y <= 1.75 + 1e-9, `${place.y}`);
});

test('the way is the same at 30 and at 144 pictures per second', () => {
    const ends = [30, 144].map((pictures) => {
        const { place, go } = person([box(0, 2, 0, 2, 1, 2.4)], undefined, pictures);
        go(0.5, AHEAD);
        go(1 / 30, { ...AHEAD, jumps: true });
        go(2.5, AHEAD);

        return place;
    });
    assert.equal(ends[0].z, ends[1].z);
    assert.ok(Math.abs(ends[0].y - ends[1].y) < 0.15, `${ends[0].y} and ${ends[1].y}`);
});

test('a cabinet that goes away while somebody hangs on it lets them fall', () => {
    const boxes = [box(0, 0.5, 0, 2, 1, 3)];
    const { place, go } = person(boxes);
    go(0.3, AHEAD);
    go(0.02, { ...AHEAD, jumps: true });
    go(1, AHEAD, ({ doing }) => doing === 'hang');
    boxes.length = 0;
    go(1.5, NOTHING);
    assert.equal(place.z, 0);
});
