/** What single letters do, in a walk as well as beside it. Who does it is up to person.js. */
const LETTERS = {
    b: 'full', e: 'list', f: 'tip', g: 'hang', h: 'help', m: 'move', n: 'right', p: 'picture', q: 'take', r: 'turn', t: 'left', v: 'style', z: 'back',
};
const OTHERS = { Backspace: 'remove', Delete: 'remove', PageDown: 'lower', PageUp: 'raise' };
/** These go on while their key or button is held, every other one counts once. */
export const LASTING = ['lower', 'raise'];

/**
 * What a pressed key asks for, or nothing when it belongs to the browser or to who types. It goes by the letter on the key,
 * because Z is elsewhere on a German keyboard, and by its place where the key has no such letter. Ctrl+Z is the same as Z.
 */
export function wish({ key, code, target, ctrlKey, altKey, metaKey }) {
    if (altKey || target.matches('input:not([type="checkbox"]), select')) {
        return undefined;
    }
    const letter = (/^[a-z]$/i.test(key) ? key : code.slice(3)).toLowerCase();

    return (ctrlKey || metaKey) && letter !== 'z' ? undefined : OTHERS[code] ?? LETTERS[letter];
}

/** Asks for what a key stands for, and says so when it is only still held. Returns what the asked one returns. */
export const ask = ({ repeat }, what, act) => (repeat && !LASTING.includes(what) ? undefined : act(what, repeat || undefined));
