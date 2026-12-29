/** Says the file name of a generated rig in words. Its parts are the axes of `scene:stack`. */
const WORDS = {
    pooled: 'all gear together', 'systems-apart': 'systems side by side', 'tops-shared': 'tops shared',
    free: 'free shape', pyramid: 'pyramid', v: 'V', tower: 'tower', mixed: 'mixed',
    upright: 'standing', turned: 'lying', stated: 'as each crew sets up',
    alternate: 'odd one alternates', centred: 'odd one in the middle', column: 'columns',
    center: 'tops in the centre', stereo: 'tops left and right', block: 'tops in a block',
    low: 'lowest at the floor', central: 'lowest in the middle',
    possible: '', impossible: 'not buildable',
};
const PART = new RegExp(`^-*(${Object.keys(WORDS).sort((a, b) => b.length - a.length).join('|')})(?=-|$)`);

/** A name with a part that is not known here stays as it is. */
export function readable(file) {
    const [, gear, stacks, parts] = file.match(/^generated\/([^/]+)\/stacked-(\d+)-(.+)$/) ?? [];
    const words = [];
    let left = parts ?? file;
    for (let part = left.match(PART); part; part = left.match(PART)) {
        words.push(WORDS[part[1]]);
        left = left.slice(part[0].length);
    }

    return parts && left === '' ? `${gear}: ${stacks} ${stacks === '1' ? 'stack' : 'stacks'}, ${words.filter(Boolean).join(', ')}` : file;
}
