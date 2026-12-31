/** The page: lists, fields and dragging. PHP answers every change, and this file shows the answer. */
import { connectBars, fullScreen, showFields, toggleBar } from './bars.js';
import { connectDoors, showLobby } from './doors.js';
import { apart, moved, restingHeight, snap } from './drag.js';
import { ask, warm } from './engine.js';
import { createHands } from './hands.js';
import { raised, stepped } from './height.js';
import { keepLast, lastRig, proveLast, tryLast } from './last.js';
import { colorOf, createLobby } from './lobby.js';
import { button, card, has, items, OPENS } from './lists.js';
import { connectLooks, give } from './looks.js';
import { lying, tipped, wayOf } from './lying.js';
import { readable } from './names.js';
import { buzz } from './pad.js';
import { connectPerson } from './person.js';
import { createRoom } from './room.js';
import { connectSettings, settings } from './settings.js';
import { undone } from './undo.js';

const RED = 0xff6b66;
const GREEN = 0x7fe3aa;
/** How many changes can be taken back. */
const MOST_UNDONE = 100;
/** More of them help nobody, and somebody in the lobby can put everything into one place. */
const MOST_FAULTS = 100;
/** Movement in pixels below which a press selects and does not drag. */
const PRESS_PX = 4;
/** The same for a game pad, in metres, and what stands for its pointer. */
const PAD_PRESS_M = 0.1;
const PAD = 'pad';
/** From this distance in pixels a dragged cabinet closes up to its neighbour, in whatever view. */
const CLOSE_PX = 10;
/** So long takes each step up or down while a key is held. After a slow answer some are made up for, but no more than one can follow. */
const STEP_MS = 80;
const MOST_STEPS = 5;
const $ = (id) => document.getElementById(id);
const canvas = $('room');
const tenthMillimetre = (value) => Math.round(value * 1e4) / 1e4;
/** Where a drag puts a value. One that it has not moved keeps all its digits. */
const shifted = (value, by) => (Math.abs(by) < 5e-5 ? value : tenthMillimetre(value + by));
const metres = (value) => `${value.toFixed(2)} m`;

let room;
let person;
let hands;
/** Every rig as `{ file, name }`. The listed ones come first and have their totals. */
let rigs = [];
/** Solved walls by the file of the rig, from the build or since the page was opened. */
const solved = new Map();
let devices = [];
let wall = { rows: [], cabinets: [], faults: [], totals: null, stock: [], models: [] };
/** How many of a device somebody has typed for the stage. Every other number is that of the wall. */
let typed = new Map();
/** The item that every press means, also one that PHP has not put up yet. An answer never picks another one. */
let selected = null;
/** The last number this page gave an item. None is given twice, so a press for one that is gone hits no other. */
let given = 0;
/** How many walls took the place of another one, because a press means nothing for the one that comes after. */
let walls = 0;
let drag = null;
/** When a held key has moved the item up or down last, or null before that. */
let lifted = null;
let unsaved = false;
/** Whether the browser has the rig as it is now, so that it is back at the next visit. */
let isKept = false;
/** The key of a request for walls to pick from, which opens none. */
const WALLS = Symbol('walls');
/** The key of a request that only takes in what the others in the lobby have done. */
const NEWS = Symbol('news');
/** What PHP has not done yet, each as `{ opens, stop }` with the key of the wall it opens, or null, and what ends it. */
const requests = new Set();
const opening = () => [...requests].filter(({ opens }) => ![null, WALLS, NEWS].includes(opens));
/** The field that somebody types in, until the number is entered. */
let typing = null;
/** Edits that PHP has not answered yet, each with the `id` of its item and what the page shows of it until then. */
const edits = new Set();
const awaited = (id) => [...edits].some((one) => one.id === id);
/** Whether PHP works on a change of the wall. */
const isBusy = () => [...requests].some(({ opens }) => opens === null);
/** How far the room shows an item from where PHP has put it, since it is dragged or was let go there. */
const ahead = new Map();
/** The rows of this wall before and after each of the last changes made here, for Undo. */
let past = [];
/** What PHP has refused since the last press. It stays to be read, whatever is said after it. */
let refusal = '';

const rowOf = (id) => wall.rows.find((row) => row.id === id);
/** Whether an item hangs in the wall that PHP has answered. */
const hung = (id) => rowOf(id).fly !== undefined;
/** Whether an item hangs as the page shows it, so also before PHP has answered the press that told it to. */
const hanging = (id) => [...edits].findLast((one) => one.id === id && one.values?.hangs !== undefined)?.values.hangs ?? hung(id);
const cabinetOf = (id) => wall.cabinets.find((cabinet) => cabinet.id === id);
const deviceOf = (id) => devices.find((device) => device.id === id);
/** How many of each device shall be arranged, by what was typed and else by the wall. */
const gear = (numbers) => new Map([...wall.stock.map(({ device, used }) => [device, used]), ...numbers]);
const offsetOf = (id) => ahead.get(id) ?? [0, 0, 0];
/** The box of a cabinet where the room shows it. */
const boxOf = ({ id, box }) => moved(box, offsetOf(id));
/** The boxes of the cabinets that can carry another one. What hangs carries nothing. */
const carriers = (cabinets, hangs = hanging) => cabinets.filter(({ id }) => !hangs(id)).map(({ box }) => box);
const say = (text) => { $('status').textContent = [refusal, text].filter(Boolean).join('. '); };
/** Says something that needs no answer, and takes it away again. */
function mention(text, milliseconds = 3000) {
    say(text);
    setTimeout(() => $('status').textContent.endsWith(text) && say(''), milliseconds);
}

/** Fills the bar, or lets it run where nobody knows how long it takes. */
function fill(loaded, all) {
    const bar = $('bar');

    if (all === undefined) {
        bar.removeAttribute('value');
    } else {
        bar.max = all;
        bar.value = loaded;
    }
}

function wait(text, loaded, all) {
    $('doing').textContent = text;
    fill(loaded, all);
}

function cancel(reason, which = requests) {
    which.forEach(({ stop }) => stop.abort(new Error(reason)));
}

/** Has the browser keep the rig for the next visit. That of a lobby belongs to all who are in there. */
function remember() {
    isKept = !lobby.isShared && keepLast({ rows: wall.rows, name: $('name').value, unsaved });
}

/** Another wall takes the place of this one. */
function replace(answer) {
    endDrag();
    walls += 1;
    selected = null;
    unsaved = false;
    past = [];
    typed.clear();
    room.bringBack();
    show(answer);
    listDevices();
    room.fit();
}

/**
 * Brings the newest wall of the lobby onto this screen, or puts this one up where there is none.
 *
 * @param {(question: object) => Promise<object>} solved
 */
async function catchUp(solved, signal) {
    while (lobby.news) {
        const { news } = lobby;
        if (news.revision === 0 && lobby.mayBuild) {
            lobby.show(news);
            if (wall.rows.length > 0) {
                await lobby.give(wall.rows, false, signal).catch((error) => {
                    lobby.leave();
                    throw error;
                });
            }
            continue;
        }

        const answer = await solved({ action: 'solve', rows: news.rows }).catch(() => null);
        signal.throwIfAborted();
        const isAnother = news.round !== lobby.round;
        lobby.show(news);
        if (answer === null) {
            // The reason of PHP can hold whatever a stranger has written, so it stays unsaid.
            throw new Error('Somebody in the lobby has sent a rig that cannot be built. The next change puts up yours');
        }
        isAnother ? replace(answer) : show(answer);
    }
}

/**
 * Asks PHP and uses its answer, or shows the reason. In the lobby the others get every changed wall first, and when one
 * of them was faster, the same is asked again for the newer wall.
 *
 * Everything is done in the order it was asked for, because each changes what the one before left. Only a wall being
 * opened is ended by whatever is asked next, so nobody waits for a rig pressed by mistake. Walls to pick from are ended
 * by the one that is opened.
 *
 * @param {?(signal: AbortSignal) => object} request the question, or null to take in only what the others have done
 * @param {?(string|symbol)} opens the wall this opens
 */
async function run(doing, request, use, opens = null) {
    if (opens !== NEWS) {
        cancel('', opens === null ? opening() : [...requests].filter((one) => ![null, NEWS].includes(one.opens)));
    }
    const mine = { opens, stop: new AbortController() };
    requests.add(mine);
    canvas.dataset.open = requests.size;
    // An edit of a large wall takes a third of a second, and a box that flashes by would only disturb.
    const notice = setTimeout(() => { $('loading').hidden = false; }, [null, NEWS].includes(opens) ? 1000 : 300);
    const { signal } = mine.stop;

    try {
        await ask(async (solve) => {
            // Everything is here before anything changes, so whatever is ended leaves the wall as it was.
            const solved = async (question) => {
                const answer = await solve(question);
                if (answer.cabinets && answer.text === undefined) {
                    answer.models = await room.build(answer.cabinets, (loaded, all) => {
                        wait('Loading models …', loaded, all);
                    }, signal);
                }
                signal.throwIfAborted();

                return answer;
            };
            for (let isTaken = false; !isTaken;) {
                wait(doing);
                await catchUp(solved, signal);
                if (request === null) {
                    return;
                }
                const answer = await solved(await request(signal));
                if (lobby.isShared && answer.models) {
                    wait('Waiting for the lobby …');
                    isTaken = await lobby.give(answer.rows, opens !== null, signal);
                } else {
                    isTaken = true;
                }
                if (isTaken) {
                    say('');
                    use(answer);
                }
            }
        }, (loaded, all) => wait(all === undefined ? doing : 'Loading PHP …', loaded, all), signal);
    } catch (error) {
        if (error.message !== '') {
            refusal = error.message;
            say('');
        }
    } finally {
        clearTimeout(notice);
        requests.delete(mine);
        canvas.dataset.open = requests.size;
        if (requests.size === 0) {
            $('loading').hidden = true;
        }
    }
}

/** Whether the wall belongs to others who only let one look at it. Then it says so. */
function isLocked() {
    if (!lobby.mayBuild) {
        mention('Only editors change this rig');
    }

    return !lobby.mayBuild;
}

/**
 * Changes one item, or adds one.
 *
 * @param {string} id
 * @param {() => object} change builds the changed row when its turn comes, from the wall as it is then
 * @param {{by: ?number[], values: ?object}} shown how far the item was dragged, or what its fields say. The page keeps
 *     showing that until PHP answers
 */
async function edit(id, change, shown = {}) {
    if (isLocked()) {
        return;
    }
    const mine = { id, ...shown };
    const meant = walls;
    edits.add(mine);
    await run('Checking the rig …', () => {
        if (walls !== meant) {
            throw new Error('Somebody in the lobby has put up another rig');
        }

        return { action: 'edit', rows: wall.rows, change: { ...change(), id } };
    }, (answer) => {
        unsaved = true;
        edits.delete(mine);
        past = [...past.slice(1 - MOST_UNDONE), [wall.rows, answer.rows]];
        show(answer);
        remember();
    });
    // Fields and dragging show an edit before PHP agrees. Refused or cancelled, it goes back.
    if (edits.delete(mine)) {
        show(wall);
    }
}

/** Takes back the last change made here, when its turn comes. One that cannot be taken back any more makes way for the one before. */
async function undo() {
    if (isLocked()) {
        return;
    }
    const meant = walls;
    let change;
    await run('Taking it back …', () => {
        change ??= walls === meant ? past.pop() : undefined;
        if (!change) {
            throw new Error('');
        }

        return { action: 'solve', rows: undone(wall.rows, ...change) };
    }, (answer) => {
        unsaved = true;
        show(answer);
        remember();
    });
    allow();
}

/** Whoever works on this wall keeps it, also while another one is being opened. */
const keep = () => cancel('Cancelled', opening());

/** Somebody takes an item, or none. */
function choose(id) {
    keep();
    select(id);
}

/** The row that an item has when the turn of a change comes. */
function present(id) {
    const row = rowOf(id);

    if (!row) {
        // It never came if something was refused before. Then that is the reason to be read.
        throw new Error(refusal === '' ? 'That item is gone' : '');
    }

    return row;
}

/** Changes the selected item where it stands, so turning it does not make it jump onto a neighbour. */
function alter(change, shown) {
    const id = selected;
    edit(id, () => {
        const row = present(id);

        return { ...row, on: row.on ?? 'floor', ...change(row) };
    }, shown);
}

/** Tips the selected item over to the right of the view, or with -1 to the left. */
function tip(step = 1) {
    if (selected === null) {
        return;
    }
    const to = room.right().map((value) => value * step);
    alter((row) => lying(tipped(wayOf(row), to)));
}

/**
 * Moves the selected item one step up, or down with -1: a stand by its length, everything else as a whole. Returns whether
 * there is one. While a key is held it goes on at about the same speed however long PHP takes, and ends with the key.
 */
function lift(way, isHeld = false) {
    if ($('fields').disabled) {
        return false;
    }
    const now = performance.now();
    const steps = isHeld && lifted ? Math.min(MOST_STEPS, Math.floor((now - lifted) / STEP_MS)) : 1;
    if (isHeld && (isBusy() || steps === 0)) {
        return true;
    }
    // A key is held for a while before it counts as that, and this while is no step.
    lifted = isHeld ? now : null;
    const isUp = $('hangs').checked;
    const [extend, height] = ['extend', 'height'].map($);
    if (!isUp && !$('extend-label').hidden) {
        const before = extend.value;
        extend.stepUp(way * steps);
        extend.value === before || extend.dispatchEvent(new Event('change', { bubbles: true }));
    } else if (isUp || way > 0) {
        const cabinet = cabinetOf(selected);
        const foot = cabinet ? cabinet.position_m[2] - cabinet.box.min[2] : 0;
        alter((row) => {
            const change = raised(row, way * steps, wall.cabinets, hung);
            if (!change) {
                throw new Error('');
            }

            return change;
        }, { values: { hangs: true, height: foot + Math.max(0, stepped((height.valueAsNumber || 0) - foot, way * steps)) } });
        select(selected);
    }

    return true;
}

/**
 * Adds an item that `hangs` or not, and returns its number. What is pressed next means it already, so quick presses do
 * the same as slow ones.
 */
function append(build, hangs = false) {
    // In the lobby each page takes the numbers of its own place, so two that add at the same moment add two items.
    do {
        given += 1;
    } while (given % lobby.places !== lobby.place || rowOf(`p${given}`));
    const id = `p${given}`;
    edit(id, build, { values: { hangs } });

    return id;
}

/** Adds a device at a place, or beside the wall. A free one ignores the neighbours and the grid. */
function add(device, place, free) {
    if (isLocked()) {
        return;
    }
    // Grid and view as they are now. The neighbours are those that stand there when its turn comes.
    const grid = $('grid').checked;
    const close = place && !free && room.span(CLOSE_PX, [place[0], place[1], 0]);
    select(append(() => {
        const [width, depth, height] = device.size_m;
        const boxes = wall.cabinets.map(({ box }) => box);
        const [x, y] = place ?? [Math.max(-width / 2, ...boxes.map(({ max }) => max[0])) + width / 2, 0];
        const box = { min: [x - width / 2, y - depth / 2, 0], max: [x + width / 2, y + depth / 2, height] };
        const [dx, dy] = close ? snap(box, boxes, carriers(wall.cabinets, hung), grid, close) : [0, 0];

        return { device: device.id, at: [tenthMillimetre(x + dx), tenthMillimetre(y + dy)] };
    }));
}

/**
 * Opens a wall in the place of this one.
 *
 * @param {string} name
 * @param {(signal: AbortSignal) => Promise<object>} read returns the question for PHP, or the wall itself
 * @param {string|symbol} key the file of a rig, so that a repeated press keeps the same download
 */
function open(name, read, key = Symbol(name)) {
    if (isLocked()) {
        return;
    }
    const [current] = opening();
    const isKept = lobby.isShared ? wall.rows.length === 0 : !unsaved && edits.size === 0;
    if (key === current?.opens || (!current && !isKept
        && !window.confirm(lobby.isShared ? 'Replace the rig for everybody in the lobby?' : 'Discard this rig?'))) {
        return;
    }

    endDrag();
    run(`Solving ${name} …`, read, (answer) => {
        if (typeof key === 'string') {
            solved.set(key, answer);
        }
        given = answer.rows.length;
        $('name').value = answer.name ?? '';
        replace(answer);
        remember();
    }, key);
}

/**
 * Puts up the rig of the last visit. Unlike one that somebody opens, it is not ended by the next press, which waits for
 * it instead. So nobody loses it by being quick.
 */
async function bringBack() {
    const last = lastRig();
    if (last === null) {
        return;
    }
    if (last.isTried && !window.confirm('This page ended the last time before your rig was up. Bring it back once more? "Cancel" forgets it.')) {
        keepLast({ rows: [] });
        return;
    }

    given = Math.max(...last.rows.map(({ id }) => Number(id.slice(1)) || 0));
    $('name').value = last.name;
    unsaved = last.unsaved;
    isKept = tryLast();
    let isUp = false;
    await run('Bringing back your rig …', () => {
        if (lobby.isOn) {
            throw new Error('');
        }

        return { action: 'solve', rows: last.rows };
    }, (answer) => {
        isUp = true;
        show(answer);
        listDevices();
        room.fit();
    });
    proveLast(isUp);
    if (!isUp && wall.rows.length === 0) {
        // It stays with the browser until something else is built, because a server out of reach is no reason to forget it.
        unsaved = false;
        $('name').value = '';
        refusal = refusal && `Your last rig is not back: ${refusal}`;
        say('');
    }
}

/** Opens a rig from the server. Any trouble with what the build has solved is no reason not to, because PHP is here too. */
function openRig({ file, name }) {
    open(name, async (signal) => {
        const ready = await solved.get(file);
        if (ready) {
            return ready;
        }

        const response = await fetch(`/scenes/${file}.yaml`, { signal });

        if (!response.ok) {
            throw new Error(`${name} did not load`);
        }

        return { action: 'open', text: await response.text() };
    }, file);
}

/** Shows what fits the stage, a drawing each. The one that is pressed goes into the room. */
function arrange() {
    const [width_m, height_m, stacks] = ['stage-width', 'stage-height', 'stage-stacks'].map((id) => $(id).valueAsNumber);
    // What is typed from now on is for the next time.
    const numbers = new Map(typed);
    items($('walls'), []);
    run(`Looking for rigs for ${width_m} × ${height_m} m …`, () => ({
        action: 'arrange', speakers: Object.fromEntries(speakers(numbers)), stage: { width_m, height_m, stacks },
    }), ({ walls }) => {
        items($('walls'), walls.map((answer) => card(answer, answer, () => open(answer.name, async () => answer), deviceOf)));
        // Many speakers make a long list, and the drawings come below it.
        $('walls').scrollIntoView({ block: 'nearest' });
    }, WALLS);
}

function save() {
    const name = $('name').value;
    run('Writing the file …', () => ({ action: 'write', rows: wall.rows, name }), (answer) => {
        const file = name.trim() === '' ? answer.file : `${name.trim()}.yaml`;
        give(new Blob([answer.text], { type: 'application/yaml' }), file);
        // Somebody can type while PHP writes.
        unsaved = $('name').value !== name;
        remember();
        say(`${file} built once more: ${answer.faults.length === 0 ? 'no floating or overlap faults reported' : `${answer.faults.length} to look at, see Rig info`}.`);
    });
}

function show(answer) {
    wall = answer;
    selected = rowOf(selected) || awaited(selected) ? selected : null;
    const { totals, faults, stock, cabinets } = wall;
    const signs = faults.length === 0 ? '' : `, ${faults.length} to check`;
    $('totals').textContent = totals
        ? `${totals.items} ${totals.items === 1 ? 'item' : 'items'}, ${totals.weight_kg} kg, ${metres(totals.width_m)} wide, ${metres(totals.height_m)} high, ${metres(totals.depth_m)} deep${signs}`
        : 'Empty';
    $('signs').textContent = signs;
    items($('faults'), faults.slice(0, MOST_FAULTS).map((fault) => button(fault.message, () => {
        choose(fault.placements[0]);
        showFields();
    }, 'Selects the item')));
    listGear();
    items($('stock'), stock.map(({ device, used, listed }) => `${deviceOf(device).name}: ${used} used, ${listed} listed`));
    $('save').disabled = cabinets.length === 0;
    $('cabinet').replaceChildren(new Option('—', ''), ...cabinets.map(({ id, device }) => new Option(`${id} ${deviceOf(device).name}`, id)));
    room.show(wall.models);
    ahead.clear();
    // What was let go since then stays there until its own answer.
    edits.forEach(({ id, by }) => by && cabinetOf(id) && place(id, offsetOf(id), by));
    select(selected);
    // Somebody can hold an item by now, such as with the press that has entered a number for another one.
    if (drag) {
        drag.start = offsetOf(drag.id);
        cabinetOf(drag.id) ? follow(drag.last) : endDrag();
    }
}

/** Frames what needs a look, what the others in the lobby hold, and what is selected here. */
function mark() {
    const held = [...lobby.people].filter(([place, id]) => place !== lobby.place && cabinetOf(id));
    const cabinet = cabinetOf(selected);
    room.mark([
        ...wall.faults.slice(0, MOST_FAULTS)
            .flatMap((fault) => fault.placements.map((placement) => [boxOf(cabinetOf(placement)), RED])),
        ...held.map(([place, id]) => [boxOf(cabinetOf(id)), colorOf(place)]),
        ...(cabinet ? [[boxOf(cabinet), GREEN]] : []),
    ]);
}

/** Offers what this page can change now. */
function allow() {
    $('left').inert = $('opening').inert = !lobby.mayBuild;
    // Without an item there is nothing to fill in, and what is below comes into sight.
    $('fields').hidden = selected === null;
    $('unselected').hidden = selected !== null;
    $('fields').disabled = $('quick').hidden = !lobby.mayBuild || selected === null;
    $('undo').disabled = !lobby.mayBuild || past.length === 0;
}

function select(id) {
    selected = id;
    if (id === null) {
        typing = null;
    }
    // An item that is still on its way has empty fields, which can be used already.
    const row = rowOf(id);
    const cabinet = cabinetOf(id);
    const range = row && !row.packed && deviceOf(row.device).extends;
    const values = row ? {
        x: row.at[0],
        y: row.at[1],
        yaw: row.yaw_deg ?? 0,
        pitch: row.pitch_deg ?? 0,
        roll: row.roll_deg ?? 0,
        height: row.fly?.height_m ?? cabinet.position_m[2],
        extend: cabinet.size_m[2],
        hangs: row.fly !== undefined,
    } : {};
    // What was entered since then stays there until its own answer.
    edits.forEach((one) => one.id === id && Object.assign(values, one.values));
    $('cabinet').value = row ? id : '';
    allow();
    lobby.hold(id);
    mark();
    ['x', 'y', 'yaw', 'pitch', 'roll', 'height', 'extend'].filter((field) => $(field) !== typing)
        .forEach((field) => { $(field).value = values[field] ?? ''; });
    $('hangs').checked = values.hangs;
    $('height-label').hidden = !values.hangs;
    $('extend-label').hidden = !range;
    [$('extend').min, $('extend').max] = range || ['', ''];
}

/**
 * What each field changes in a row. Moved across or back, or taken down, an item lands anew. The box for hanging turns
 * over whatever is so when its turn comes, like the buttons beside it.
 */
const FIELDS = {
    x: (row, value) => value !== row.at[0] && { at: [value, row.at[1]], on: undefined },
    y: (row, value) => value !== row.at[1] && { at: [row.at[0], value], on: undefined },
    yaw: (row, value) => ({ yaw_deg: value }),
    pitch: (row, value) => ({ pitch_deg: value }),
    roll: (row, value) => ({ roll_deg: value }),
    extend: (row, value) => ({ extend_to_m: value }),
    height: (row, value) => ({ fly: { ...row.fly, height_m: value } }),
    hangs: (row) => (row.fly
        ? { fly: undefined, on: undefined }
        : { fly: { height_m: cabinetOf(row.id).position_m[2], id: 'truss' } }),
};

function pointer(event) {
    const { left, top, width, height } = canvas.getBoundingClientRect();

    return [(event.clientX - left) / width * 2 - 1, 1 - (event.clientY - top) / height * 2];
}

function listDevices() {
    const wanted = $('device-search').value;
    const found = devices.filter(({ id, name, category, subtype }) => has(`${id} ${name} ${category} ${subtype}`, wanted));
    const used = new Set(wall.stock.map(({ device }) => device));
    // What the wall is made of comes first, because more of the same is what most walls need.
    found.sort((a, b) => used.has(b.id) - used.has(a.id));
    items($('devices'), found.length === 0 ? ['Nothing found'] : found.map((device) => {
        const entry = button(`${device.name}, ${device.weight_kg} kg`, () => (person.isWalking ? hands.take(device) : add(device)),
            'Puts it beside your rig, in a walk into your hand. Drag it to choose the place');
        entry.draggable = true;
        entry.addEventListener('dragstart', (event) => event.dataTransfer.setData('text/plain', device.id));

        return entry;
    }));
}

/** The number of one speaker that shall be arranged. */
function gearRow({ id, name }, value) {
    const row = document.createElement('li');
    const label = Object.assign(document.createElement('label'), { textContent: `${name} `, title: 'How many of them you have. 0 leaves it out' });
    const number = Object.assign(document.createElement('input'), { type: 'number', min: 0, max: 99, name: id, value });
    number.addEventListener('input', () => {
        keep();
        typed.set(id, Math.floor(number.valueAsNumber) || 0);
        countSpeakers();
    });
    label.append(number);
    row.append(label);

    return row;
}

/** Lists the speakers to arrange: those of the wall, and those that somebody has added. What is typed stays as it is. */
function listGear() {
    const list = $('gear');
    const numbers = new Map([...gear(typed)].filter(([id]) => deviceOf(id).category === 'speaker'));
    const fields = new Map([...list.querySelectorAll('input')].map((field) => [field.name, field]));
    fields.forEach((field, id) => numbers.has(id) || field.closest('li').remove());
    numbers.forEach((number, id) => {
        if (!fields.has(id)) {
            list.append(gearRow(deviceOf(id), number));
        } else if (!typed.has(id)) {
            fields.get(id).value = number;
        }
    });
    $('more').replaceChildren(new Option('Add a speaker …', ''), ...devices
        .filter(({ id, category }) => category === 'speaker' && !numbers.has(id))
        .map(({ id, name }) => new Option(name, id)));
    countSpeakers();
}

const speakers = (numbers) => [...gear(numbers)].filter(([device, count]) => count > 0 && deviceOf(device).category === 'speaker');

function countSpeakers() {
    const count = speakers(typed).reduce((sum, [, number]) => sum + number, 0);
    $('arrange').textContent = count === 0 ? 'Suggest' : `Suggest with ${count} ${count === 1 ? 'speaker' : 'speakers'}`;
    $('arrange').disabled = count === 0;
}

function listRigs() {
    const wanted = $('rig-search').value.trim();
    const [width, height] = ['stage-width', 'stage-height'].map((id) => $(id).valueAsNumber || Infinity);
    const listed = rigs.filter(({ totals }) => totals);
    const found = wanted === ''
        ? listed.filter(({ totals }) => totals.width_m <= width && totals.height_m <= height)
        : rigs.filter(({ file, name }) => has(`${file} ${name}`, wanted));
    items($('rigs'), [
        ...found.slice(0, 100).map((rig) => (rig.totals
            ? card(rig, solved.get(rig.file), () => openRig(rig), deviceOf)
            : button(rig.name, () => openRig(rig), OPENS))),
        found.length > 100 && `${found.length - 100} more, search for them`,
        wanted === '' && found.length < listed.length && `${listed.length - found.length} are bigger than the stage`,
        wanted !== '' && found.length === 0 && 'Nothing found',
    ].filter(Boolean));
}

function shift(id, by) {
    ahead.set(id, by);
    room.shift(id, by);
}

/** All cabinets but one, with the boxes where the room shows them. */
const around = (id) => wall.cabinets.filter((cabinet) => cabinet.id !== id)
    .map((cabinet) => ({ id: cabinet.id, box: boxOf(cabinet) }));

/** How far what hangs can go up or down: to the floor. PHP takes nothing that ends below, and heights are rounded. */
const aboveFloor = (box, by) => Math.max(by, Math.min(0, 1e-4 - box.min[2]));

/** Shows an item moved from `start`, an offset like those in `ahead`, on whatever carries it there. What hangs stays up. */
function place(id, start, by) {
    const box = moved(cabinetOf(id).box, start);
    const lift = hanging(id)
        ? aboveFloor(box, by[2])
        : restingHeight(moved(box, by), apart(box, carriers(around(id)))) - box.min[2];
    shift(id, [start[0] + by[0], start[1] + by[1], start[2] + lift]);
}

/** Takes an item at the point where a pointer has met it. A press on the selected one lets go of it, a drag does not. */
function take({ id, point }, event) {
    const again = selected === id;
    choose(id);
    drag = { pointerId: event.pointerId, id, again, through: point, from: room.follow(...pointer(event), point), start: offsetOf(id), by: [0, 0, 0], x: event.clientX, y: event.clientY, last: event };
}

/** Takes what a game pad points at, which is what the middle of the view shows. */
function grab() {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    const hit = room.pick(0, 0);
    if (drag) {
        return;
    }
    if (hit) {
        take(hit, { pointerId: PAD, clientX: left + width / 2, clientY: top + height / 2 });
    } else {
        choose(null);
    }
}

/** Release the camera without committing a stale preview. */
function endDrag() {
    if (drag) {
        shift(drag.id, drag.start);
        room.hold(false);
        drag = null;
    }
}

function drop() {
    const { id, by, moving, again } = drag;

    if (by.every((value) => value === 0)) {
        endDrag();
        if (!moving) {
            again ? select(null) : showFields();
        }

        return;
    }

    // It stays in view where it was let go, until PHP has put it there or refused.
    room.hold(false);
    drag = null;
    edit(id, () => {
        const { on, ...row } = present(id);
        const at = row.at.map((value, axis) => shifted(value, by[axis]));
        const height = row.fly && shifted(row.fly.height_m, aboveFloor(cabinetOf(id).box, by[2]));

        if (height === row.fly?.height_m && at.every((value, axis) => value === row.at[axis])) {
            // It was only lifted and turns out to stand, or pulled down where the floor holds it, so nothing has moved.
            throw new Error('');
        }

        return { ...row, at, fly: row.fly && { ...row.fly, height_m: height } };
    }, { by });
}

function follow(event) {
    const to = room.follow(...pointer(event), drag.through);
    drag.last = event;

    if (!drag.from || to === null || !lobby.mayBuild) {
        return;
    }
    const free = to.map((value, axis) => value - drag.from[axis]);
    // A pad points at the same place of the screen while the view moves, so there the way in the room counts.
    if (drag.pointerId === PAD ? !drag.moving && Math.hypot(...free) < PAD_PRESS_M : Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < PRESS_PX) {
        // Only a press so far, or back where it was taken. Then it stays as it was, whatever the grid says.
        drag.by = [0, 0, 0];
        shift(drag.id, drag.start);

        return;
    }

    // From where the room showed it when it was taken, which can be ahead of PHP.
    const box = moved(cabinetOf(drag.id).box, drag.start);
    const hangs = hanging(drag.id);
    const others = around(drag.id);
    const [dx, dy] = event.altKey ? [0, 0] : snap(
        moved(box, free),
        apart(box, others.map((cabinet) => cabinet.box)),
        hangs ? [] : apart(box, carriers(others)),
        $('grid').checked,
        room.span(CLOSE_PX, to),
    );
    // Only what hangs goes up or down. A truss just put onto a stand does once PHP has answered, so its way is kept until
    // then. The floor counts at its turn too, because a height typed just before moves the item first.
    drag.by = [free[0] + dx, free[1] + dy, hangs || awaited(drag.id) ? free[2] : 0];
    drag.moving = true;
    place(drag.id, drag.start, drag.by);
}

/** Where a device goes that is dropped on a cabinet: beside it on its left or right side, else on the middle of it. */
function onto({ id, side: [side] }, { size_m: [width, depth] }) {
    const { min, max } = boxOf(cabinetOf(id));

    return side === 0
        ? [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2]
        : [side < 0 ? min[0] - width / 2 : max[0] + width / 2, min[1] + depth / 2];
}

/** Whoever walks goes on. Firefox lets the mouse go together with its full screen and tells so a moment later, which else ends a walk. */
async function toggleFull() {
    const walks = room.pause();
    await fullScreen();
    await new Promise((resolve) => setTimeout(resolve, 100));
    if (walks) {
        room.resume();
    }
}

/** Lets the mouse go, so that somebody who walks can take a device from the list. */
function pickDevice() {
    room.pause();
    document.exitPointerLock?.();
    $('of-devices').open = true;
    toggleBar('left', true);
    $('device-search').select();
}

/** What the hands of somebody who walks do to the wall. While PHP works on one change, no other begins, because it would be aimed at the wall before. */
function connectHands() {
    hands = createHands($('slots'), room, {
        cabinets: () => wall.cabinets,
        hangs: hung,
        grid: () => $('grid').checked,
        kind: (id) => deviceOf(rowOf(id).device),
        way: (id) => wayOf(rowOf(id)),
    }, {
        put(device, place) {
            if (!isBusy()) {
                buzz(15);
                append(() => ({ device: device.id, at: place.at.slice(0, 2).map(tenthMillimetre), ...lying(place) }));
            }
        },
        move(id, place) {
            if (isBusy()) {
                return false;
            }
            buzz(15);
            const { box } = cabinetOf(id);
            const by = box.min.map((value, axis) => (place.box.min[axis] + place.box.max[axis] - value - box.max[axis]) / 2);
            const [x, y, height] = place.at.map(tenthMillimetre);
            edit(id, () => {
                const { on, ...row } = present(id);

                return { ...row, at: [x, y], ...lying(place), fly: row.fly && { ...row.fly, height_m: height } };
            }, { by });
            // Until PHP has answered it is shown there, the way it was.
            shift(id, by);

            return true;
        },
        remove(id) {
            if (!isBusy()) {
                edit(id, () => ({ ...present(id), remove: true }));
            }
        },
        /** As a click does beside a walk, a second time lets go of it, unless it `stays`. Returns whether it was selected before. */
        select(id, stays) {
            const before = selected;
            choose(id === before && !stays ? null : id);

            return id === before;
        },
        lift,
        isLocked,
    });
}

/** Before somebody walks. What the wall is made of is at hand first. */
function takeInHand() {
    endDrag();
    choose(null);
    const inUse = [...new Set(wall.rows.map(({ device }) => deviceOf(device)))];
    hands.start(lobby.mayBuild ? [...inUse, ...devices.filter((device) => !inUse.includes(device))] : []);
}

const lobby = createLobby({
    news() {
        if (![...requests].some(({ opens }) => opens === NEWS)) {
            run('Taking in what the others did …', null, null, NEWS);
        }
    },
    people() {
        showLobby(lobby);
        allow();
        mark();
    },
    figures: (moved) => room.meet(moved),
    end(reason) {
        refusal = reason;
        say('');
    },
});

function connect() {
    ['pointerdown', 'keydown'].forEach((name) => document.addEventListener(name, () => { refusal = ''; }, { capture: true }));
    document.addEventListener('pointerdown', ({ target }) => {
        // A number that is still typed goes to its item before anything else counts. On iOS a button leaves the focus there.
        if (target !== typing) {
            typing?.blur();
        }
    }, { capture: true });
    // Before the camera controls see the event, so that they stay still while a cabinet is dragged.
    canvas.addEventListener('pointerdown', (event) => {
        if (person.isWalking || person.take(event)) {
            return;
        }
        const hit = event.isPrimary && event.button === 0 ? room.pick(...pointer(event)) : null;

        if (hit) {
            take(hit, event);
            room.hold(true);
            canvas.setPointerCapture(event.pointerId);
        }
    }, { capture: true });
    canvas.addEventListener('pointermove', (event) => drag?.pointerId === event.pointerId && follow(event));
    canvas.addEventListener('pointerup', (event) => drag?.pointerId === event.pointerId && drop());
    canvas.addEventListener('lostpointercapture', (event) => drag?.pointerId === event.pointerId && endDrag());
    canvas.addEventListener('pointercancel', (event) => drag?.pointerId === event.pointerId && endDrag());

    canvas.addEventListener('dragover', (event) => event.preventDefault());
    canvas.addEventListener('drop', (event) => {
        event.preventDefault();
        const device = deviceOf(event.dataTransfer.getData('text/plain'));
        const hit = room.pick(...pointer(event));
        const at = device && (hit ? onto(hit, device) : room.follow(...pointer(event), [0, 0, 0]));
        if (at) {
            add(device, at, event.altKey);
        }
    });

    const views = document.querySelectorAll('[data-view]');
    views.forEach((element) => element.addEventListener('click', () => {
        views.forEach((other) => other.setAttribute('aria-pressed', String(other === element)));
        room.look(element.dataset.view);
    }));
    $('fit').addEventListener('click', () => {
        room.rest();
        room.fit();
    });
    $('grid').addEventListener('change', () => room.showGrid($('grid').checked));
    $('cancel').addEventListener('click', () => {
        endDrag();
        cancel('Cancelled', [...requests].filter(({ opens }) => opens !== NEWS));
    });
    $('name').addEventListener('input', () => {
        keep();
        if (wall.cabinets.length > 0) {
            unsaved = true;
            remember();
        }
    });
    $('device-search').addEventListener('input', listDevices);
    ['rig-search', 'stage-width', 'stage-height'].forEach((id) => $(id).addEventListener('input', listRigs));
    $('more').addEventListener('change', ({ target: { value } }) => {
        typed.set(value, 1);
        listGear();
        // The next thing to say is how many.
        document.querySelector(`#gear [name="${value}"]`).select();
    });
    $('stage').addEventListener('submit', (event) => {
        event.preventDefault();
        arrange();
    });
    $('file').addEventListener('change', () => {
        const [file] = $('file').files;
        $('file').value = '';
        if (file) {
            $('filing').hidePopover();
            open(file.name, async () => ({ action: 'open', text: await file.text() }));
        }
    });

    // A browser that reads numbers the English way would drop "1,5" without a word.
    document.addEventListener('beforeinput', (event) => {
        if (event.target.type === 'number' && event.data?.includes(',')) {
            event.preventDefault();
            document.execCommand('insertText', false, event.data.replace(',', '.'));
        }
    });
    $('selected').addEventListener('submit', (event) => event.preventDefault());
    $('cabinet').addEventListener('change', () => choose($('cabinet').value || null));
    $('fields').addEventListener('input', ({ target }) => {
        keep();
        typing = target;
    });
    $('fields').addEventListener('change', ({ target: { id, checked, valueAsNumber } }) => {
        const value = id === 'hangs' ? checked : valueAsNumber;
        typing = null;
        if (Number.isNaN(value)) {
            // Emptied, so nothing was entered.
            select(selected);

            return;
        }
        alter((row) => FIELDS[id](row, value), { values: { [id]: value } });
        // The field for the height comes and goes with the box for hanging, also before PHP answers.
        select(selected);
    });
    $('fields').addEventListener('focusout', () => {
        if (typing) {
            // Typed back to what it was, so nothing was entered. The item can have changed since.
            typing = null;
            select(selected);
        }
    });
    $('turn').addEventListener('click', () => alter((row) => ({ yaw_deg: ((row.yaw_deg ?? 0) + 90) % 360 })));
    $('tip').addEventListener('click', () => tip());
    $('remove').addEventListener('click', () => {
        alter(() => ({ remove: true }));
        select(null);
    });
    $('copy').addEventListener('click', () => {
        const original = selected;
        select(append(() => {
            const row = present(original);
            const { min, max } = cabinetOf(original).box;

            return { ...row, on: undefined, at: [tenthMillimetre(row.at[0] + max[0] - min[0]), row.at[1]] };
        }, $('hangs').checked));
    });
    document.querySelectorAll('[data-press]').forEach((element) => element.addEventListener('click', () => $(element.dataset.press).click()));
    $('save').addEventListener('click', save);
    window.addEventListener('beforeunload', (event) => {
        if ((unsaved && !isKept) || edits.size > 0 || typing) {
            event.preventDefault();
        }
    });
}

try {
    connectBars((isFull) => person.full(isFull));
    room = createRoom(canvas, settings());
    connectSettings(room.set);
    const read = (name) => fetch(name).then((response) => response.json());
    const [scenes, listed, about] = await Promise.all(['/scenes.json', '/answers/listed.json', '/answers/devices.json'].map(read));
    devices = about.devices;
    listed.forEach(({ file }) => solved.set(file, read(`/answers/rigs/${file}.json`)
        .then((answer) => answer.cabinets && answer)
        .catch(() => null)));
    rigs = [...listed, ...scenes.filter((file) => !solved.has(file)).map((file) => ({ file, name: readable(file) }))];
    // Speakers first, because a wall is made of them.
    devices.sort((a, b) => (b.category === 'speaker') - (a.category === 'speaker') || a.name.localeCompare(b.name));
    connectHands();
    const looks = connectLooks(room, { say, mention });
    person = connectPerson(canvas, room, hands, {
        full: toggleFull,
        style: looks.next,
        picture: looks.save,
        ...Object.fromEntries(Object.entries({ turn: 'turn', take: 'copy', remove: 'remove', hang: 'hangs' })
            .map(([what, id]) => [what, () => $(id).click()])),
        tip,
        raise: (isHeld) => lift(1, isHeld),
        lower: (isHeld) => lift(-1, isHeld),
        next: (step, isHeld) => lift(-step, isHeld),
        grab,
        drag: () => drag?.pointerId === PAD && follow(drag.last),
        drop: () => drag?.pointerId === PAD && drop(),
        back: undo,
        left: () => toggleBar('left'),
        right: () => toggleBar('right'),
        list: pickDevice,
    }, { pointer, pressPx: PRESS_PX, begin: takeInHand, step: lobby.step, mention });
    connect();
    $('file').disabled = false;
    // After a reload or on the way back, a browser can have the box as somebody left it.
    room.showGrid($('grid').checked);
    listDevices();
    listRigs();
    show(wall);
    room.fit();
    $('cancel').hidden = false;
    warm();
    connectDoors(lobby, {
        hasOwn: () => unsaved || edits.size > 0,
        clear: () => open('an empty rig', async () => ({ action: 'solve', rows: [] })),
    });
    // From then on the rig is this page's own.
    $('leave').addEventListener('click', remember);
    if (!lobby.isOn) {
        bringBack();
    }
} catch (error) {
    say(`The builder did not start. Reload the page to try again. (${error.message})`);
}
$('loading').hidden = true;
