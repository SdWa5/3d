/** The window of the lobby: the ways in, who is there, and for the owner of a private one the links. */
import { keep, kept } from './kept.js';
import { colorOf, countOpen } from './lobby.js';

/** What stands behind # leads into a lobby and stays in the browser, so no server reads the key of a private one there. */
const OPEN = '#open-lobby';
const PRIVATE = /^#lobby-([\w-]{22})$/;
const ROLES = {
    owner: 'This lobby is yours.',
    editor: 'You build here as an editor.',
    player: 'You are here as a player. You walk through the room and change nothing.',
    spectator: 'You are here as a spectator. Nobody sees where you look.',
};
/** The private lobby made in this browser: its secret, and the key for editors that its address shows. */
const OWN = 'lobby';
/** Seconds until the number of people in the open lobby is asked again. */
const COUNT_S = 30;
/** How many build in the open lobby, null while nobody has said it. */
let playing = null;
const $ = (id) => document.getElementById(id);

const linkFor = (key) => `#lobby-${key}`;
const goTo = (address) => address === location.hash || history.replaceState(null, '', address || location.pathname);

/** 16 random bytes, written for an address. */
function newSecret() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));

    return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function whoIsHere(lobby) {
    const others = lobby.people.size - 1;
    if (lobby.isShut) {
        return 'This lobby is not open right now. It opens as soon as whoever made it comes back. Trying again …';
    }
    if (!lobby.isThere) {
        return 'The lobby does not answer. Trying again …';
    }

    return others < 1 ? 'Nobody else is here right now.' : `${others} ${others === 1 ? 'other is' : 'others are'} here.`;
}

function whoPlays() {
    if (playing === null) {
        return '';
    }

    return playing === 0 ? 'Nobody is there right now.' : `${playing} ${playing === 1 ? 'person is' : 'people are'} there right now.`;
}

function howLong({ endsAt, door }) {
    if (door) {
        return 'The rig stays until nobody was here for a day.';
    }

    return endsAt === null ? '' : `The rig starts afresh at ${
        new Date(endsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`;
}

/** Shows how things are in the lobby. */
export function showLobby(lobby) {
    const { isOn, isThere, isShut, door, role, keys, place } = lobby;
    $('of-lobby').textContent = !isOn ? `Lobby${playing ? ` (${playing})` : ''}` : isThere ? `Lobby: ${lobby.people.size} here` : `Lobby: ${isShut ? 'not open' : 'no answer'}`;
    $('outside').hidden = isOn;
    $('inside').hidden = !isOn;
    $('playing').textContent = whoPlays();
    $('own').textContent = kept(OWN).secret ? 'Back to yours' : 'Create one';
    $('which').textContent = door ? 'Private lobby' : 'Open lobby';
    $('others').textContent = whoIsHere(lobby);
    $('ends').textContent = howLong(lobby);
    $('role').hidden = !isThere;
    $('role').textContent = door ? ROLES[role] : '';
    $('seen').hidden = !isThere || role === 'spectator';
    $('colour').style.background = colorOf(place);
    $('links').hidden = $('close').hidden = !keys;
    $('back').hidden = $('clear').hidden = !lobby.mayBuild;
    if (keys) {
        // Whoever copies the address gives away the link for editors and not the lobby itself.
        keep(OWN, { secret: door.key, editor: keys.editor });
        goTo(linkFor(keys.editor));
    } else if (!isOn && (location.hash === OPEN || PRIVATE.test(location.hash))) {
        goTo('');
    }
}

/**
 * @param {ReturnType<import('./lobby.js').createLobby>} lobby
 * @param {{hasOwn: () => boolean, clear: () => void}} wall whether there is something here that would be lost, and empties it
 */
export function connectDoors(lobby, { hasOwn, clear }) {
    const enter = (door, address) => {
        if (hasOwn() && !window.confirm('If somebody is building in the lobby, their rig takes the place of this one. Go on?')) {
            return;
        }
        lobby.join(door);
        // So that the address leads others here, and this page back after a reload.
        goTo(address);
    };
    const arrive = () => {
        const address = location.hash;
        const [, key] = address.match(PRIVATE) ?? [];
        if (address !== OPEN && !key) {
            return;
        }
        lobby.isOn && lobby.leave();
        const { secret, editor } = kept(OWN);
        enter(key ? key === editor ? { key: secret, open: true } : { key } : null, address);
    };

    const count = async () => {
        if (!lobby.isOn && document.visibilityState === 'visible') {
            playing = await countOpen();
            showLobby(lobby);
        }
    };

    $('join').addEventListener('click', () => enter(null, OPEN));
    $('own').addEventListener('click', () => {
        const { secret } = kept(OWN);
        // Nothing is lost on the way into a new one, because it begins with the wall of this page.
        secret ? enter({ key: secret, open: true }, '') : lobby.join({ key: newSecret(), open: true });
    });
    $('leave').addEventListener('click', () => {
        lobby.leave();
        count();
    });
    $('close').addEventListener('click', () => {
        if (window.confirm('Close this lobby for everybody? Its links will not work any more.')) {
            keep(OWN, {});
            lobby.shut();
        }
    });
    $('back').addEventListener('click', lobby.back);
    $('clear').addEventListener('click', clear);
    document.querySelectorAll('[data-link]').forEach((button) => button.addEventListener('click', async () => {
        const link = new URL(linkFor(lobby.keys[button.dataset.link]), location.href).href;
        try {
            await navigator.clipboard.writeText(link);
            $('copied').textContent = `Copied: ${button.textContent.toLowerCase()}`;
        } catch {
            window.prompt('Copy this link', link);
        }
    }));
    window.addEventListener('hashchange', arrive);
    arrive();
    showLobby(lobby);
    count();
    setInterval(count, COUNT_S * 1000);
    document.addEventListener('visibilitychange', count);
    $('lobby').addEventListener('toggle', ({ newState }) => newState === 'open' && count());
}
