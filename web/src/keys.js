/** What single letters do, in a walk as well as beside it. Who does it is up to person.js. */
const LETTERS = {
    b: 'full', e: 'list', f: 'tip', h: 'help', n: 'right', p: 'picture', q: 'take', r: 'turn', t: 'left', v: 'style', z: 'back',
};

/**
 * What a pressed key asks for, or nothing when it belongs to the browser or to who types. It goes by the letter on the key,
 * because Z is elsewhere on a German keyboard, and by its place where the key has no such letter. Ctrl+Z is the same as Z.
 */
export function wish({ key, code, target, ctrlKey, altKey, metaKey }) {
    if (altKey || target.matches('input, select')) {
        return undefined;
    }
    const letter = (/^[a-z]$/i.test(key) ? key : code.slice(3)).toLowerCase();

    return (ctrlKey || metaKey) && letter !== 'z' ? undefined : LETTERS[letter];
}
