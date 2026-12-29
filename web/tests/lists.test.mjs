import assert from 'node:assert/strict';
import { test } from 'node:test';
import { front } from '../src/front.js';
import { readable } from '../src/names.js';

test('a generated rig is called by its words, and any other name stays', () => {
    assert.equal(
        readable('generated/sdwa5/stacked-2-pooled--------mixed---turned--centred---stereo-low-----possible'),
        'sdwa5: 2 stacks, all gear together, mixed, lying, odd one in the middle, tops left and right, lowest at the floor',
    );
    for (const name of ['generated/sdwa5/stacked-1-pooled--------sideways-possible', 'generated/sdwa5/other', '_solo/pyramid']) {
        assert.equal(readable(name), name);
    }
});

test('the front view draws what stands in front last, with a line at each cabinet\'s own top', () => {
    const upright = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const lying = [[0, 0, 1], [0, 1, 0], [-1, 0, 0]];
    const drawn = front([
        { device: 'top', matrix: upright, box: { min: [0, -1, 0], max: [1, 0, 2] } },
        { device: 'sub', matrix: lying, box: { min: [3, 1, 0], max: [5, 2, 1] } },
    ], (id) => ({ category: 'speaker', subtype: id }));

    assert.deepEqual([...drawn.matchAll(/<rect x="([^"]+)"/g)].map(([, x]) => x), ['3.00', '0.00', '5.30']);
    assert.deepEqual([...drawn.matchAll(/ d="([^"]+)"/g)].map(([, line]) => line), ['M4.94 -0.28L4.94 -0.72', 'M0.28 -1.94L0.72 -1.94']);
});
