/**
 * A lobby: one wall on several screens, the open one or a private one. The server keeps the newest wall, see
 * lobby/server.php. A page solves its own edits and sends the wall with the revision it was made from. When somebody else
 * was faster, the server does not take it, and the page makes the edit again on the newer wall.
 */
const ADDRESS = `${location.origin.replace(/^http/, 'ws')}/live`;
/** Seconds between two tries to get back in, the last one again and again. */
const AGAIN_S = [1, 2, 4, 8, 15];
/** After this time without an answer the connection is dead, such as after a change from Wi-Fi to the phone network. */
const PATIENCE_MS = 8000;
/** Half as often as the server takes a message, so that who walks can build as well. */
const STEP_MS = 200;
const NOBODY = { isThere: false, people: new Map() };
const OUTSIDE = { ...NOBODY, isOn: false, isShut: false, door: null, role: null, keys: null, place: 0, places: 1, endsAt: null, shown: null, round: null };
const BUILDERS = ['owner', 'editor'];
/** Hues for the others, none near the red and the green of the page. */
const HUES = [205, 275, 45, 320, 180, 25, 240, 300];
/** What marks somebody in the lobby, by their place there. */
export const hueOf = (place) => HUES[place % HUES.length];
export const colorOf = (place) => `hsl(${hueOf(place)}, 90%, 68%)`;

/**
 * Asks how many people build in the open lobby right now, without going in. Asked like for a private lobby, because
 * whoever connects for the open one is in it.
 *
 * @returns {Promise<?number>} null when nobody says
 */
export const countOpen = () => new Promise((resolve) => {
    const asking = new WebSocket(`${ADDRESS}?private`);
    asking.onopen = () => asking.send('{"count": true}');
    asking.onmessage = ({ data }) => resolve(JSON.parse(data).here ?? null);
    // It also ends after the answer, which stays then.
    asking.onclose = () => resolve(null);
});

/**
 * @param {object} page
 * @param {() => void} page.news hears that the server has a wall which is not on this screen yet
 * @param {() => void} page.people hears of everything else that has changed
 * @param {(figures: Map<number, ?Array>) => void} page.figures hears who has moved, and all at once when nobody is there any more
 * @param {(reason: string) => void} page.end hears why the server has ended this
 */
export function createLobby({ news, people, figures, end }) {
    let socket = null;
    let tries = 0;
    let timer = 0;
    /** The newest wall of the server, or null before its first word. */
    let latest = null;
    let holds = null;
    /** Where this page's own figure is, what the others know of it, and the timer until they may hear of it again. */
    let [at, told, stepping] = [null, null, 0];
    /** The wall that was sent and has no answer yet, and the promise of the last answer. */
    let waiting = null;
    let answered = Promise.resolve();

    function settle(how, value) {
        const sent = waiting;
        waiting = null;
        clearTimeout(sent?.late);
        sent?.[how](value);
    }

    function send(message) {
        if (socket?.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify(message));
        }
    }

    const step = () => {
        clearTimeout(stepping);
        stepping = 0;
        if (lobby.isThere && lobby.role !== 'spectator' && JSON.stringify(at) !== JSON.stringify(told)) {
            told = at;
            send({ at });
            stepping = setTimeout(step, STEP_MS);
        }
    };
    const byPlace = (entries) => new Map(Object.entries(entries).map(([place, value]) => [Number(place), value]));

    function hear({ people: there, figures: moved, shut, refused, over, mine, place, places, role, keys = null, ends_s, ...wall }) {
        const sent = waiting;
        if (moved) {
            const others = byPlace(moved);
            others.delete(lobby.place);
            figures(others);

            return;
        }
        if (there) {
            lobby.people = byPlace(there);
        } else if (shut) {
            lobby.isShut = true;
        } else if (over) {
            close();
            end(refused);
        } else if (refused) {
            settle('reject', new Error(refused));
        } else {
            latest = { rows: sent?.rows, ...wall };
            lobby.endsAt = ends_s === null ? null : Date.now() + ends_s * 1000;
            if (place !== undefined) {
                // A server that has started again counts from the beginning, so its numbers say nothing about this screen.
                Object.assign(lobby, { place, places, role, keys, isThere: true, isShut: false, shown: null });
                tries = 0;
                send({ holds });
                told = null;
                step();
                // The answer to what was sent last can have been lost with the connection.
                settle('resolve', JSON.stringify(sent?.rows) === JSON.stringify(latest.rows));
            } else if (mine !== undefined) {
                settle('resolve', mine);
            }
            if (lobby.news && (!sent || sent.signal.aborted)) {
                news();
            }
        }
        people();
    }

    function lost(which) {
        if (which && socket === which) {
            socket = null;
            which.close();
            Object.assign(lobby, NOBODY);
            figures(null);
            timer = setTimeout(connect, 1000 * AGAIN_S[Math.min(tries, AGAIN_S.length - 1)]);
            tries += 1;
            people();
        }
    }

    function connect() {
        const { door } = lobby;
        const mine = new WebSocket(`${ADDRESS}?${door ? 'private' : 'open'}`);
        socket = mine;
        if (door) {
            // Not in the address, which ends up in the logs of a server.
            mine.onopen = () => mine.send(JSON.stringify(door));
        }
        mine.onmessage = ({ data }) => socket === mine && hear(JSON.parse(data));
        mine.onclose = () => lost(mine);
    }

    function close() {
        const last = socket;
        clearTimeout(timer);
        socket = null;
        latest = null;
        last?.close();
        Object.assign(lobby, OUTSIDE);
        figures(null);
        // From here on the wall is this page's own again, so an edit that waits for the others just counts.
        settle('resolve', true);
        people();
    }

    const lobby = {
        // Whether somebody wants to be in it, whether the server answers, what each place holds with this page's own
        // included, when the wall ends in milliseconds, and revision and round of the wall on this screen. A round
        // begins when another wall takes the place of one. Of a private lobby what opens it, whether it is shut, what one
        // is there, and for its owner the key for each other role.
        ...OUTSIDE,

        /** Whether this page shares its wall. That stays so while the connection is gone for a moment. */
        get isShared() { return latest !== null; },
        /** The wall that the server has and this screen has not, or null. */
        get news() { return latest !== null && latest.revision !== lobby.shown ? latest : null; },
        /** Whether this page can change its wall. It cannot at the door of a private lobby, because what is there takes its place. */
        get mayBuild() { return lobby.door === null || BUILDERS.includes(lobby.role); },
        /** @param {?{key: string, open: ?boolean}} door the key of a private lobby, with `open` for its owner */
        join(door = null) {
            Object.assign(lobby, { isOn: true, door });
            tries = 0;
            connect();
            people();
        },
        leave: close,
        /** A wall of the server is on this screen now. */
        show({ revision, round }) {
            Object.assign(lobby, { shown: revision, round });
        },
        /**
         * Gives the wall to the others, as soon as there is a connection.
         *
         * @param {boolean} replaces whether it takes the place of whatever is there, such as an opened rig
         * @returns {Promise<boolean>} false when somebody else was faster
         */
        async give(rows, replaces, signal) {
            // One that was cancelled gets its answer first, so that no answer is taken for that of another one.
            await answered.catch(() => {});
            signal.throwIfAborted();
            const over = socket;
            answered = new Promise((resolve, reject) => {
                waiting = { rows, signal, resolve, reject, late: setTimeout(() => lost(over), PATIENCE_MS) };
            });
            send({ rows, base: replaces ? undefined : lobby.shown });
            const isTaken = await answered;
            signal.throwIfAborted();
            if (isTaken && latest) {
                lobby.show(latest);
            }

            return isTaken;
        },
        /** Tells the others which item is selected here. */
        hold(id) {
            if (id !== holds) {
                holds = id;
                send({ holds });
            }
        },
        /** Tells the others where one walks, as across, back, up, direction and what one does. Null after a walk. */
        step(figure) {
            at = figure;
            stepping ||= setTimeout(step);
        },
        /** Asks for the wall before this one, for everybody. */
        back: () => send({ back: true }),
        /** Ends the lobby for everybody. Its owner can open it again. */
        shut() {
            send({ close: true });
            close();
        },
    };
    window.addEventListener('offline', () => lost(socket));

    return lobby;
}
