/** The page: lists, fields and dragging. PHP answers every change, and this file shows the answer. */
import { apart, moved, restingHeight, snap } from './drag.js';
import { ask } from './engine.js';
import { createRoom } from './room.js';

const RED = 0xff6b66;
const GREEN = 0x7fe3aa;
/** Movement in pixels below which a press selects and does not drag. */
const PRESS_PX = 4;
/** From this distance in pixels a dragged cabinet closes up to its neighbour, in whatever view. */
const CLOSE_PX = 10;
const $ = (id) => document.getElementById(id);
const canvas = $('room');
const tenthMillimetre = (value) => Math.round(value * 1e4) / 1e4;
/** Where a drag puts a value. One that it has not moved keeps all its digits. */
const shifted = (value, by) => (Math.abs(by) < 5e-5 ? value : tenthMillimetre(value + by));
const metres = (value) => `${value.toFixed(2)} m`;
/** Whether a text has every word of a search, in any order. */
const has = (text, search) => search.toLowerCase().split(/\s+/).every((word) => text.toLowerCase().includes(word));

let room;
let scenes = [];
let listed = [];
let devices = [];
let wall = { rows: [], cabinets: [], faults: [], totals: null, stock: [], models: [] };
/** The item that every press means, also one that PHP has not put up yet. An answer never picks another one. */
let selected = null;
/** The highest number of an item so far. None is given twice, so a press for one that is gone hits no other. */
let given = 0;
let drag = null;
let unsaved = false;
/** What PHP has not done yet, each as `{ opens, stop }` with the name of the wall it opens, or null, and what ends it. */
const requests = new Set();
const opening = () => [...requests].filter(({ opens }) => opens !== null);
/** The field that somebody types in, until the number is entered. */
let typing = null;
/** Edits that PHP has not answered yet, each with the `id` of its item and what the page shows of it until then. */
const edits = new Set();
const awaited = (id) => [...edits].some((one) => one.id === id);
/** How far the room shows an item from where PHP has put it, since it is dragged or was let go there. */
const ahead = new Map();
/** What PHP has refused since the last press. It stays to be read, whatever is said after it. */
let refusal = '';

const rowOf = (id) => wall.rows.find((row) => row.id === id);
/** Whether an item hangs in the wall that PHP has answered. */
const hung = (id) => rowOf(id).fly !== undefined;
/** Whether an item hangs as the page shows it, so also before PHP has answered the press that told it to. */
const hanging = (id) => [...edits].findLast((one) => one.id === id && one.field === 'hangs')?.value ?? hung(id);
const cabinetOf = (id) => wall.cabinets.find((cabinet) => cabinet.id === id);
const deviceOf = (id) => devices.find((device) => device.id === id);
const offsetOf = (id) => ahead.get(id) ?? [0, 0, 0];
/** The box of a cabinet where the room shows it. */
const boxOf = ({ id, box }) => moved(box, offsetOf(id));
/** The boxes of the cabinets that can carry another one. What hangs carries nothing. */
const carriers = (cabinets, hangs = hanging) => cabinets.filter(({ id }) => !hangs(id)).map(({ box }) => box);
const say = (text) => { $('status').textContent = [refusal, text].filter(Boolean).join('. '); };

function items(list, entries) {
    list.replaceChildren(...entries.map((entry) => {
        const item = document.createElement('li');
        item.append(entry);

        return item;
    }));
}

function button(text, press) {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = text;
    element.addEventListener('click', press);

    return element;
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

/**
 * Asks PHP and uses its answer, or shows the reason.
 *
 * Everything is done in the order it was asked for, because each changes what the one before left. Only a wall being
 * opened is ended by whatever is asked next, so nobody waits for a rig pressed by mistake.
 *
 * @param {?string} opens name of the wall this opens
 */
async function run(doing, request, use, opens = null) {
    cancel('', opening());
    const mine = { opens, stop: new AbortController() };
    requests.add(mine);
    // An edit of a large wall takes a third of a second, and a box that flashes by would only disturb.
    const notice = setTimeout(() => { $('loading').hidden = false; }, opens === null ? 1000 : 300);

    try {
        await ask((signal) => {
            wait(doing);

            return request(signal);
        }, async (answer, signal) => {
            // Everything is here before anything changes, so whatever is ended leaves the wall as it was.
            if (answer.text === undefined) {
                answer.models = await room.build(answer.cabinets, (loaded, all) => {
                    wait('Loading models …', loaded, all);
                }, signal);
            }
            signal.throwIfAborted();
            say('');
            use(answer);
        }, (loaded, all) => wait(all === undefined ? doing : 'Loading PHP …', loaded, all), mine.stop.signal);
    } catch (error) {
        if (error.message !== '') {
            refusal = error.message;
            say('');
        }
    } finally {
        clearTimeout(notice);
        requests.delete(mine);
        if (requests.size === 0) {
            $('loading').hidden = true;
        }
    }
}

/**
 * Changes one item, or adds one.
 *
 * @param {string} id
 * @param {() => object} change builds the changed row when its turn comes, from the wall as it is then
 * @param {{by: ?number[], field: ?string, value: *}} shown how far the item was dragged, or what was entered where. The
 *     page keeps showing that until PHP answers
 */
async function edit(id, change, shown = {}) {
    const mine = { id, ...shown };
    edits.add(mine);
    await run('Checking the wall …', () => ({ action: 'edit', rows: wall.rows, change: { ...change(), id } }), (answer) => {
        unsaved = true;
        edits.delete(mine);
        show(answer);
    });
    // Fields and dragging show an edit before PHP agrees. Refused or cancelled, it goes back.
    if (edits.delete(mine)) {
        show(wall);
    }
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

/** Adds an item that `hangs` or not. What is pressed next means it already, so quick presses do the same as slow ones. */
function append(build, hangs = false) {
    given += 1;
    const id = `p${given}`;
    edit(id, build, { field: 'hangs', value: hangs });
    select(id);
}

/** Adds a device at a place, or beside the wall. A free one ignores the neighbours and the grid. */
function add(device, place, free) {
    // Grid and view as they are now. The neighbours are those that stand there when its turn comes.
    const grid = $('grid').checked;
    const close = place && !free && room.span(CLOSE_PX, [place[0], place[1], 0]);
    append(() => {
        const [width, depth, height] = device.size_m;
        const boxes = wall.cabinets.map(({ box }) => box);
        const [x, y] = place ?? [Math.max(-width / 2, ...boxes.map(({ max }) => max[0])) + width / 2, 0];
        const box = { min: [x - width / 2, y - depth / 2, 0], max: [x + width / 2, y + depth / 2, height] };
        const [dx, dy] = close ? snap(box, boxes, carriers(wall.cabinets, hung), grid, close) : [0, 0];

        return { device: device.id, at: [tenthMillimetre(x + dx), tenthMillimetre(y + dy)] };
    });
}

/**
 * Opens a wall in the place of this one.
 *
 * @param {string} name
 * @param {(signal: AbortSignal) => Promise<string>} read
 */
function open(name, read) {
    // A repeat press keeps the same download. Two local files can have the same name.
    const [current] = opening();
    if ((read === rig && name === current?.opens) || (!current && (unsaved || edits.size > 0) && !window.confirm('Discard this wall?'))) {
        return;
    }

    endDrag();
    run(`Solving ${name} …`, async (signal) => ({ action: 'open', text: await read(name, signal) }), (answer) => {
        selected = null;
        given = answer.rows.length;
        unsaved = false;
        $('name').value = answer.name;
        show(answer);
        room.fit();
        // On a phone the list is below the room.
        canvas.scrollIntoView({ block: 'nearest' });
    }, read === rig ? name : 'file:' + name);
}

/** The text of a rig from the server. */
async function rig(name, signal) {
    const response = await fetch(`/scenes/${name}.yaml`, { signal });

    if (!response.ok) {
        throw new Error(`${name} did not load`);
    }

    return response.text();
}

function save() {
    const name = $('name').value;
    run('Writing the file …', () => ({ action: 'write', rows: wall.rows, name }), (answer) => {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([answer.text], { type: 'application/yaml' }));
        link.download = name.trim() === '' ? answer.file : `${name.trim()}.yaml`;
        // Its address is good until the page is left, because a phone asks somebody before it loads the file.
        link.click();
        // Somebody can type while PHP writes.
        unsaved = $('name').value !== name;
        say(`${link.download} built once more: ${answer.faults.length === 0 ? 'no floating or overlap faults reported' : `${answer.faults.length} to look at, see Checks`}.`);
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
    items($('faults'), faults.map((fault) => button(fault.message, () => choose(fault.placements[0]))));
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
        height: row.fly?.height_m,
        extend: cabinet.size_m[2],
        hangs: row.fly !== undefined,
    } : {};
    // What was entered since then stays there until its own answer.
    edits.forEach((one) => { if (one.id === id && one.field) values[one.field] = one.value; });
    $('cabinet').value = row ? id : '';
    $('fields').disabled = id === null;
    room.mark([
        ...wall.faults.flatMap((fault) => fault.placements.map((placement) => [boxOf(cabinetOf(placement)), RED])),
        ...(cabinet ? [[boxOf(cabinet), GREEN]] : []),
    ]);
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
    items($('devices'), found.length === 0 ? ['Nothing found'] : found.map((device) => {
        const entry = button(`${device.name}, ${device.weight_kg} kg`, () => add(device));
        entry.draggable = true;
        entry.addEventListener('dragstart', (event) => event.dataTransfer.setData('text/plain', device.id));

        return entry;
    }));
}

function listRigs() {
    const wanted = $('rig-search').value.trim();
    const found = wanted === '' ? listed : scenes.filter((name) => has(name, wanted));
    items($('rigs'), [
        ...found.slice(0, 100).map((name) => button(name, () => open(name, rig))),
        found.length > 100 && `${found.length - 100} more, search for them`,
        found.length === 0 && 'Nothing found',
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
        if (again && !moving) {
            select(null);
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

    if (!drag.from || to === null) {
        return;
    }
    if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < PRESS_PX) {
        // Only a press so far, or back where it was taken. Then it stays as it was, whatever the grid says.
        drag.by = [0, 0, 0];
        shift(drag.id, drag.start);

        return;
    }

    // From where the room showed it when it was taken, which can be ahead of PHP.
    const box = moved(cabinetOf(drag.id).box, drag.start);
    const hangs = hanging(drag.id);
    const others = around(drag.id);
    const free = to.map((value, axis) => value - drag.from[axis]);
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
        const hit = event.isPrimary && event.button === 0 ? room.pick(...pointer(event)) : null;

        if (hit) {
            // A click on the selected item lets go of it, a drag does not.
            const again = selected === hit.id;
            choose(hit.id);
            room.hold(true);
            canvas.setPointerCapture(event.pointerId);
            drag = { pointerId: event.pointerId, id: hit.id, again, through: hit.point, from: room.follow(...pointer(event), hit.point), start: offsetOf(hit.id), by: [0, 0, 0], x: event.clientX, y: event.clientY, last: event };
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
    $('fit').addEventListener('click', () => room.fit());
    $('grid').addEventListener('change', () => room.showGrid($('grid').checked));
    $('cancel').addEventListener('click', () => {
        endDrag();
        cancel('Cancelled');
    });
    $('name').addEventListener('input', () => {
        keep();
        unsaved ||= wall.cabinets.length > 0;
    });
    $('device-search').addEventListener('input', listDevices);
    $('rig-search').addEventListener('input', listRigs);
    $('file').addEventListener('change', () => {
        const [file] = $('file').files;
        $('file').value = '';
        if (file) {
            open(file.name, () => file.text());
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
        alter((row) => FIELDS[id](row, value), { field: id, value });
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
    $('lay').addEventListener('click', () => alter((row) => ({ roll_deg: ((row.roll_deg ?? 0) + 90) % 360 })));
    $('remove').addEventListener('click', () => {
        alter(() => ({ remove: true }));
        select(null);
    });
    $('copy').addEventListener('click', () => {
        const original = selected;
        append(() => {
            const row = present(original);
            const { min, max } = cabinetOf(original).box;

            return { ...row, on: undefined, at: [tenthMillimetre(row.at[0] + max[0] - min[0]), row.at[1]] };
        }, $('hangs').checked);
    });
    $('save').addEventListener('click', save);
    window.addEventListener('beforeunload', (event) => {
        if (unsaved || edits.size > 0 || typing) {
            event.preventDefault();
        }
    });
}

const start = new AbortController();

try {
    room = createRoom(canvas);
    [scenes, listed] = await Promise.all([
        ...['/scenes.json', '/answers/listed.json'].map((name) => fetch(name).then((response) => response.json())),
        ask(() => ({ action: 'devices' }), (answer) => { devices = answer.devices; }, fill, start.signal),
    ]);
    // Speakers first, because a wall is made of them.
    devices.sort((a, b) => (b.category === 'speaker') - (a.category === 'speaker') || a.name.localeCompare(b.name));
    connect();
    $('file').disabled = false;
    // After a reload or on the way back, a browser can have the box as somebody left it.
    room.showGrid($('grid').checked);
    listDevices();
    listRigs();
    show(wall);
    room.fit();
    $('cancel').hidden = false;
} catch (error) {
    start.abort(error);
    say(`The builder did not start. Reload the page to try again. (${error.message})`);
}
$('loading').hidden = true;
