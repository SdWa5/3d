import assert from 'node:assert/strict';
import { test } from 'node:test';
import { opened } from '../src/angle.js';

/** The degrees from left to right. */
const across = (up, aspect) => Math.atan(Math.tan(up * Math.PI / 360) * aspect) * 360 / Math.PI;

test('a narrow room opens further up, a wide one less, and neither becomes a slice', () => {
    assert.ok(Math.abs(opened(50, 1.6) - 50) < 1e-9);
    const [narrow, wide] = [opened(50, 0.6), opened(50, 2.4)];
    assert.ok(narrow > 70 && narrow < 80, `${narrow}`);
    assert.ok(wide > 38 && wide < 45, `${wide}`);
    assert.ok(across(narrow, 0.6) > across(50, 0.6) * 1.4, 'an upright phone sees hardly more to the sides');
    assert.ok(across(wide, 2.4) > across(50, 1.6), 'a wide room sees less to the sides');
});

test('no view opens beyond what still looks like a room', () => {
    assert.equal(opened(110, 0.4), 120);
});
