import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apart, moved, restingHeight, snap } from '../src/drag.js';

const cube = (x, y = 0, z = 0) => ({ min: [x, y, z], max: [x + 1, y + 1, z + 1] });
const near = (actual, expected) => actual.forEach((value, axis) => assert.ok(Math.abs(value - expected[axis]) < 1e-9, `${actual}`));

test('a cabinet rests on the highest top it overlaps, and beside a neighbour on the floor', () => {
    assert.equal(restingHeight(cube(0.5), [cube(0), cube(0, 0, 1)]), 2);
    assert.equal(restingHeight(cube(1), [cube(0)]), 0);
});

test('what stands on a cabinet, also through others, is no place for it to land', () => {
    const [load, onLoad, beside] = [cube(0.5, 0, 1), cube(0.5, 0, 2), cube(2)];
    assert.deepEqual(apart(cube(0), [onLoad, beside, load]), [beside]);
});

/** What the hand holds moves as `snap` says. The reach is 13 cm, as 10 pixels of a small wall in the room view. */
const settled = (box, others, { standing = others, grid = false, reach = [0.13, 0.13] } = {}) =>
    moved(box, snap(box, others, standing, grid, reach)).min.slice(0, 2);

test('a cabinet closes up to one within reach, and stays where it is further away', () => {
    near(settled(cube(1.12, 0.1), [cube(0)]), [1, 0]);
    near(settled(cube(1.14, 0.3), [cube(0)]), [1.14, 0.3]);
});

test('a cabinet that grazes its neighbour goes beside it, and one that covers half of it goes on top', () => {
    near(settled(cube(0.6), [cube(0)]), [1, 0]);
    near(settled(cube(-0.6, 0.2), [cube(0)]), [-1, 0.2]);
    near(settled(cube(0.45), [cube(0)]), [0.45, 0]);
});

test('a cabinet over two that touch takes their joint, and beside a taller one it stays down', () => {
    const row = [cube(0), cube(1)];
    near(settled(cube(0.42), row), [0.5, 0]);
    near(settled(cube(0.6, 0), [cube(0), cube(0, 0, 1), cube(1)]), [1, 0]);
});

test('without room beside its neighbour a cabinet goes on top', () => {
    near(settled(cube(0.7), [cube(0), cube(1.5)]), [0.75, 0]);
});

test('what hangs is no obstacle, and nothing blocks what hangs', () => {
    near(settled(cube(0.7, 0.3), [cube(0)], { standing: [] }), [0.7, 0.3]);
});

test('further away an edge lines up within 3 cm', () => {
    near(settled(cube(5.029, 3), [cube(0, 0), cube(5, 0)]), [5, 3]);
    near(settled(cube(5.031, 3), [cube(0, 0), cube(5, 0)]), [5.031, 3]);
});

test('a third cabinet takes the gap of the first two, on either side and between them', () => {
    const pair = [cube(0), cube(1.4)];
    near(settled(cube(2.82), pair), [2.8, 0]);
    near(settled(cube(-1.41), pair), [-1.4, 0]);
    near(settled(cube(1.99), [cube(0), cube(4)]), [2, 0]);
});

test('the grid holds the centre only while it is shown', () => {
    near(settled(cube(10.06, 10.06), [], { grid: true }), [10, 10]);
    near(settled(cube(10.06, 10.06), []), [10.06, 10.06]);
});

test('a direction in which the hand does not move stays as it is', () => {
    near(settled(cube(1.1, 0.06), [cube(0)], { grid: true, reach: [0.13, 0] }), [1, 0.06]);
});

test('a box moves as a whole', () => {
    assert.deepEqual(moved(cube(0), [1, 2]), cube(1, 2));
});
