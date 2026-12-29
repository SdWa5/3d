/** Draws the front view of a wall as SVG, the person for scale beside it. */
const COLOURS = { sub: '#5b7fd6', top: '#e0a458', truss: '#6b6b80', stand: '#4a4a5c' };
const OTHER = '#8a6bb0';
const SPACE_M = 0.1;
const point = (x, z) => `${x.toFixed(2)} ${(-z).toFixed(2)}`;

/** A light line at the edge that is the cabinet's own top, because one on its side looks like one that stands. */
function ownTop([[, , across], , [, , up]], { min, max }) {
    const [x, z] = [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2];
    const [wide, tall] = [(max[0] - min[0]) / 2 - 0.06, (max[2] - min[2]) / 2 - 0.06];
    if (Math.abs(up) >= 0.7) {
        return `M${point(x - wide / 2, z + Math.sign(up) * tall)}L${point(x + wide / 2, z + Math.sign(up) * tall)}`;
    }

    return Math.abs(across) >= 0.7
        ? `M${point(x + Math.sign(across) * wide, z - tall / 2)}L${point(x + Math.sign(across) * wide, z + tall / 2)}`
        : '';
}

/**
 * @param {object[]} cabinets as PHP answers them
 * @param {(id: string) => object} deviceOf
 * @returns {string}
 */
export function front(cabinets, deviceOf) {
    // From the back to the front, so what stands in front covers what stands behind it.
    const drawn = cabinets.toSorted((a, b) => b.box.max[1] - a.box.max[1]).map(({ device, matrix, box }) => {
        const { category, subtype } = deviceOf(device);
        const colour = COLOURS[category === 'speaker' ? subtype : category] ?? OTHER;
        const [width, height] = [box.max[0] - box.min[0], box.max[2] - box.min[2]].map((value) => value.toFixed(2));
        const [x, y] = point(box.min[0], box.max[2]).split(' ');

        return `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${colour}"/><path d="${ownTop(matrix, box)}" stroke="#fff" stroke-width=".05"/>`;
    });
    const left = Math.min(...cabinets.map(({ box }) => box.min[0])) - SPACE_M;
    const right = Math.max(...cabinets.map(({ box }) => box.max[0])) + 3 * SPACE_M;
    const top = Math.max(1.8, ...cabinets.map(({ box }) => box.max[2])) + SPACE_M;

    return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" preserveAspectRatio="xMidYMax" viewBox="${point(left, top)} ${(right - left + 0.5).toFixed(2)} ${(top + SPACE_M).toFixed(2)}">`
        + `<g stroke="#0a0a0f" stroke-width=".03">${drawn.join('')}</g><rect x="${right.toFixed(2)}" y="-1.75" width=".4" height="1.75" rx=".2" fill="#7fe3aa"/></svg>`;
}
