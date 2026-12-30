/**
 * Reads a game pad, such as the one of an Xbox.
 *
 * A browser tells of a pad once a button was pressed on it. It has no events for what comes after, so the pad is read before
 * every picture, from then on until it is gone.
 */

/** A stick this close to its middle rests, because none comes back to it exactly. */
const DEAD = 0.15;
const HELD_MS = 350;
/** A trigger counts as pressed from here on, and as let go below the second value. */
const [DOWN, UP] = [0.5, 0.3];
/** The standard layout by number, https://w3c.github.io/gamepad/#remapping, with the names an Xbox pad has on it. */
const BUTTONS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS', 'up', 'down', 'left', 'right'];
/**
 * The Xbox pad of 2016 with its first firmware numbers its buttons without gaps. Linux takes the numbers for names, and Firefox
 * trusts the names, so there most buttons stand elsewhere, and a pressed stick is never told.
 */
const FIRST_XBOX = ['A', 'B', 'Y', 'LB', 'View', 'Menu', 'LT', 'RT', null, null, null, null, 'up', 'down', 'left', 'right', null, null, 'X', 'RB'];
const namesOf = (pad) => (pad?.id?.startsWith('045e-02e0-') && navigator.userAgent.includes('Linux') ? FIRST_XBOX : BUTTONS);

/** Those with the standard layout first, because a wheel or a keyboard can call itself a game pad as well. */
const pads = () => [...navigator.getGamepads?.() ?? []].filter((pad) => pad?.connected).sort((a, b) => (b.mapping === 'standard') - (a.mapping === 'standard'));

/** Where a stick points, right and up, from 0 where its rest ends to 1 at the rim. */
function stick(x = 0, y = 0) {
    const far = Math.hypot(x, y);
    const strength = Math.min(1, Math.max(0, far - DEAD) / (1 - DEAD));

    return strength === 0 ? [0, 0] : [x / far * strength, -y / far * strength];
}

/** Shakes the phone or the pad, where the browser can. */
export function buzz(milliseconds) {
    navigator.vibrate?.(milliseconds);
    pads()[0]?.vibrationActuator?.playEffect?.('dual-rumble', { duration: 4 * milliseconds, strongMagnitude: 0.5, weakMagnitude: 0.8 })?.catch?.(() => {});
}

/**
 * @param {(pad: {left: number[], right: number[], pulled: number[], pressed: string[], held: string[], lasting: string[], released: string[], tapped: string[], seconds: number}) => void} hear
 *     gets both sticks, how far LT and RT are pulled, and the buttons that were pressed, held for a while and let go since
 *     the last picture. Tapped are those that were let go before they counted as held, lasting those that are held still
 * @param {(known: boolean) => void} found hears of a new pad, and whether the browser knows its layout
 */
export function connectPad(hear, found) {
    /** When each button that is down was pressed. */
    const since = new Map();
    let [frame, before, mine] = [0, 0, -1];

    const read = (now) => {
        // Only this one, so that nothing else goes on where it was lost.
        const pad = pads().find(({ index }) => index === mine);
        const names = namesOf(pad);
        const down = names.filter((name, index) => name !== null && (pad?.buttons[index]?.value ?? 0) > (since.has(name) ? UP : DOWN));
        const pressed = down.filter((name) => !since.has(name));
        const released = [...since.keys()].filter((name) => !down.includes(name));
        const tapped = released.filter((name) => before - since.get(name) < HELD_MS);
        const lasting = down.filter((name) => since.has(name) && now - since.get(name) >= HELD_MS);
        const held = lasting.filter((name) => before - since.get(name) < HELD_MS);
        pressed.forEach((name) => since.set(name, now));
        released.forEach((name) => since.delete(name));
        const [x, y, right, up] = pad?.axes ?? [];
        const pulled = ['LT', 'RT'].map((name) => Math.max(0, (pad?.buttons[names.indexOf(name)]?.value ?? 0) - DEAD) / (1 - DEAD));
        hear({ left: stick(x, y), right: stick(right, up), pulled, pressed, held, lasting, released, tapped, seconds: Math.min(0.1, (now - before) / 1000) });
        before = now;
        frame = pad ? requestAnimationFrame(read) : 0;
    };

    addEventListener('gamepadconnected', () => {
        const [pad] = pads();
        if (!pad || (frame !== 0 && pad.index === mine)) {
            return;
        }
        mine = pad.index;
        found(pad.mapping === 'standard');
        if (frame === 0) {
            before = performance.now();
            frame = requestAnimationFrame(read);
        }
    });
}
