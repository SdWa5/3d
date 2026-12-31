/**
 * Lets several browsers build at one wall through the real server of the lobby. LOBBY is the command that starts it, and
 * without it the PHP of this computer does. Needs `composer install` in `lobby/` and `npm run build` before it.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { connect } from 'node:net';
import { join } from 'node:path';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import { chromium } from 'playwright-core';
import { ORIGIN, respond } from './site.mjs';

const PORT = process.env.LOBBY_PORT ?? '8397';
const COMMAND = process.env.LOBBY ?? `exec php ${join(import.meta.dirname, '../../lobby/server.php')} start`;
const SERVER = `ws://127.0.0.1:${PORT}`;
const FLEXY = 'Flexy Folded Horn Hybrid';
const RIG = 'full-rig-stereo';
let browser;
let server;
let complaints;
/** Everybody in the test, each in a browser window of their own. */
let people;

async function start() {
    server = spawn(COMMAND, { shell: true, env: { ...process.env, PORT, ORIGIN }, stdio: ['ignore', 'ignore', 'inherit'], detached: true });
    for (let tries = 0; tries < 100; tries += 1) {
        const isUp = await new Promise((resolve) => {
            const socket = connect(Number(PORT), '127.0.0.1');
            socket.once('connect', () => { socket.end(); resolve(true); });
            socket.once('error', () => resolve(false));
        });
        // Docker opens the port before the server behind it listens, so only a word from it counts.
        if (isUp && await stranger().then(({ socket }) => { socket.close(); return true; }, () => false)) {
            return;
        }
        await pause(100);
    }
    throw new Error('the server of the lobby did not start');
}

async function stop() {
    const ended = new Promise((resolve) => { server.once('exit', resolve); });
    process.kill(-server.pid, 'SIGTERM');
    await ended;
}

/** Somebody without the page, who can send anything. With a key it is somebody at the door of a private lobby. */
async function stranger({ origin = ORIGIN, door = '', key } = {}) {
    const socket = new WebSocket(`${SERVER}/live${door}`, { headers: { Origin: origin } });
    const heard = [];
    await new Promise((resolve, reject) => {
        socket.addEventListener('open', () => key && socket.send(JSON.stringify({ key })));
        socket.addEventListener('message', ({ data }) => { heard.push(JSON.parse(data)); resolve(); });
        socket.addEventListener('close', () => reject(new Error('closed')));
        socket.addEventListener('error', () => reject(new Error('refused')));
    });

    return { socket, heard, say: (message) => socket.send(JSON.stringify(message)) };
}

/** Somebody with the page. `cut` ends their connection as a lost network does, and `isOut` keeps them from a new one. */
async function person(address = '') {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const one = { page, isOut: false, cut: () => {} };
    page.on('console', (message) => message.type() === 'error' && complaints.push(message.text()));
    page.on('pageerror', (error) => complaints.push(String(error)));
    page.setDefaultTimeout(30_000);
    await page.context().route('**/*', respond);
    // Reading the real clipboard would need a permission that not every browser of a test gives.
    await page.addInitScript(() => { navigator.clipboard.writeText = async (text) => { window.copied = text; }; });
    await page.context().routeWebSocket(/\/live(\?.*)?$/, (side) => {
        if (one.isOut) {
            side.close();

            return;
        }
        const socket = new WebSocket(`${SERVER}/live${new URL(side.url()).search}`, { headers: { Origin: ORIGIN } });
        const open = new Promise((resolve) => { socket.addEventListener('open', resolve); });
        side.onMessage(async (text) => { await open; socket.send(text); });
        side.onClose(() => socket.close());
        socket.addEventListener('message', ({ data }) => side.send(data));
        socket.addEventListener('close', () => side.close());
        one.cut = () => socket.close();
    });
    page.on('dialog', (dialog) => dialog.accept());
    await page.goto(`${ORIGIN}/${address}`);
    await page.locator('#devices button').first().waitFor();
    people.push(one);

    return Object.assign(one, {
        press: (id) => page.locator(`#${id}`).click(),
        /** The window of the lobby is open only while one of its buttons is needed. */
        async lobby(id) {
            await page.locator('#of-lobby').click();
            await page.locator(`#${id}`).click();
            await page.keyboard.press('Escape');
        },
        /** The end of the address that leads others into the private lobby. */
        async link(role) {
            await page.locator('#of-lobby').click();
            await page.locator(`[data-link="${role}"]`).click();
            await page.locator('#copied', { hasText: role }).waitFor();
            await page.keyboard.press('Escape');

            return new URL(await page.evaluate(() => window.copied)).hash;
        },
        walk: () => page.locator('#walk').press('Enter'),
        stand: () => page.keyboard.press('Escape'),
        /** Waits until so many others are to be seen. */
        sees: (count) => page.waitForFunction((wanted) => (document.getElementById('room').dataset.others ?? '')
            .split(' ').filter(Boolean).length === wanted, count),
        add: (name) => page.locator('#devices button', { hasText: name }).click(),
        /** Waits until the wall has so many items. */
        has: (items) => page.locator('#totals', { hasText: new RegExp(`^${items} items?,`) }).waitFor(),
        meets: (count) => page.locator('#of-lobby', { hasText: `${count} here` }).waitFor(),
        says: (text) => page.locator('#status', { hasText: text }).waitFor(),
        items: () => page.locator('#cabinet option').evaluateAll((options) => options.map(({ value }) => value).filter(Boolean).sort()),
    });
}

/** How many points of the room on one page have the colour that the window of the lobby shows on the page of another. */
async function dots(page, other) {
    const colour = await other.locator('#colour').evaluate((sample) => getComputedStyle(sample).backgroundColor.match(/\d+/g).map(Number));
    const picture = (await page.locator('#room').screenshot()).toString('base64');

    return page.evaluate(async ([encoded, wanted]) => {
        /** The hue in degrees, or null for what is nearly grey or black. */
        const hueOf = ([red, green, blue]) => {
            const most = Math.max(red, green, blue);
            const range = most - Math.min(red, green, blue);
            if (range < 0.3 * most || most < 60) {
                return null;
            }

            return 60 * (most === red ? (green - blue) / range : most === green ? 2 + (blue - red) / range : 4 + (red - green) / range);
        };
        const image = await createImageBitmap(new Blob([Uint8Array.from(atob(encoded), (letter) => letter.charCodeAt(0))]));
        const context = new OffscreenCanvas(image.width, image.height).getContext('2d');
        context.drawImage(image, 0, 0);
        const { data } = context.getImageData(0, 0, image.width, image.height);
        let count = 0;
        for (let at = 0; at < data.length; at += 4) {
            const hue = hueOf(data.subarray(at, at + 3));
            count += hue !== null && Math.abs((hue - hueOf(wanted) + 900) % 360 - 180) < 12;
        }

        return count;
    }, [picture, colour]);
}

before(async () => {
    browser = await chromium.launch({ executablePath: process.env.CHROME });
});

beforeEach(async () => {
    complaints = [];
    people = [];
    await start();
});

afterEach(async () => {
    await Promise.all(people.map(({ page }) => page.close()));
    await stop();
    assert.deepEqual(complaints, []);
});

after(() => browser?.close());

test('two people build at one wall', async () => {
    const [one, two] = await Promise.all([person(), person()]);
    await one.add(FLEXY);
    await one.has(1);
    await one.lobby('join');
    await one.meets(1);

    await two.lobby('join');
    await Promise.all([one.meets(2), two.meets(2), two.has(1)]);
    await two.add(FLEXY);
    await Promise.all([one.has(2), two.has(2)]);
    await two.press('remove');
    await one.has(1);

    await two.lobby('leave');
    await one.meets(1);
    await two.add(FLEXY);
    await two.has(2);
    assert.equal((await one.items()).length, 1);
});

test('whoever is outside sees how many are in the open lobby, and is not counted', async () => {
    const [one, two] = await Promise.all([person('#open-lobby'), person('#open-lobby')]);
    await Promise.all([one.meets(2), two.meets(2)]);
    const three = await person();
    await three.lobby('own');
    await three.meets(1);
    const four = await person();
    await four.page.locator('#of-lobby', { hasText: /^Lobby \(2\)$/ }).waitFor();
    await one.lobby('leave');
    await two.meets(1);
    // The window asks once more, and whoever asked is not in the lobby.
    await four.page.locator('#of-lobby').click();
    await four.page.locator('#playing', { hasText: '1 person is there right now.' }).waitFor();
    await two.lobby('leave');
    await two.page.locator('#of-lobby', { hasText: /^Lobby$/ }).waitFor();
    await four.page.keyboard.press('Escape');
    await four.page.locator('#of-lobby').click();
    await four.page.locator('#playing', { hasText: 'Nobody is there right now.' }).waitFor();
});

test('undo takes back what one has done oneself, and nothing of the others', async () => {
    const [one, two] = await Promise.all([person('#open-lobby'), person('#open-lobby')]);
    await Promise.all([one.meets(2), two.meets(2)]);
    await one.add(FLEXY);
    await two.has(1);
    await two.add(FLEXY);
    await one.has(2);
    await one.press('undo');
    await Promise.all([one.has(1), two.has(1)]);
    await one.page.locator('#undo[disabled]').waitFor();
    // Two copies its own and somebody removes the copy, so there is nothing left to take back.
    await two.press('copy');
    await one.has(2);
    await one.page.locator('#cabinet').selectOption({ index: 2 });
    await one.press('remove');
    await two.has(1);
    await two.press('undo');
    await two.press('undo');
    await Promise.all([one.has(0), two.has(0)]);
    await one.press('undo');
    await Promise.all([one.has(1), two.has(1)]);
});

test('the address leads into the lobby, also after a reload', async () => {
    const one = await person('#open-lobby');
    await one.meets(1);
    await one.add(FLEXY);
    await one.has(1);
    // Chromium asks before it leaves a changed wall, and the answer is yes.
    await one.page.reload();
    await one.meets(1);
    await one.has(1);
});

test('a rig of one\'s own does not come along through an address, and that of the lobby is kept only after leaving', async () => {
    const [one, two] = await Promise.all([person(), person('#open-lobby')]);
    await two.meets(1);
    await two.add(FLEXY);
    await two.press('copy');
    await two.has(2);
    await one.add(FLEXY);
    await one.has(1);
    const keeps = () => one.page.evaluate(() => JSON.parse(localStorage.getItem('wall')).rows.length);
    await one.page.evaluate(() => history.replaceState(null, '', '#open-lobby'));
    await one.page.reload();
    await Promise.all([one.has(2), two.meets(2)]);
    await one.add(FLEXY);
    await Promise.all([one.has(3), two.has(3)]);
    assert.equal(await keeps(), 1);
    await one.lobby('leave');
    assert.equal(await keeps(), 3);
});

test('whatever two people do at the same moment is all there', async () => {
    const [one, two] = await Promise.all([person('#open-lobby'), person('#open-lobby')]);
    await Promise.all([one.meets(2), two.meets(2)]);
    await Promise.all([one, two].map(async ({ add, press }) => {
        await add(FLEXY);
        for (let copies = 0; copies < 4; copies += 1) {
            await press('copy');
        }
    }));

    await Promise.all([one.has(10), two.has(10)]);
    const items = await one.items();
    assert.equal(new Set(items).size, 10);
    assert.deepEqual(await two.items(), items);
});

test('an opened rig is there for everybody, and the wall before it comes back', async () => {
    const [one, two] = await Promise.all([person('#open-lobby'), person('#open-lobby')]);
    await Promise.all([one.meets(2), two.meets(2)]);
    await one.add(FLEXY);
    await two.has(1);

    await two.page.locator('#rig-search').fill(RIG);
    await two.page.locator('#rigs button').first().click();
    await two.page.waitForFunction(() => document.querySelectorAll('#cabinet option').length > 5);
    const rig = await two.items();
    await one.has(rig.length);

    await one.lobby('clear');
    await Promise.all([one.has(0), two.has(0)]);
    await two.lobby('back');
    await Promise.all([one.has(rig.length), two.has(rig.length)]);
    await two.lobby('back');
    await Promise.all([one.has(1), two.has(1)]);
});

test('who walks goes on while the others build and open another wall', async () => {
    const [one, two] = await Promise.all([person('#open-lobby'), person('#open-lobby')]);
    await Promise.all([one.meets(2), two.meets(2)]);
    await one.page.locator('#walk').click();
    await two.add(FLEXY);
    await one.has(1);
    await two.page.locator('#rig-search').fill(RIG);
    await two.page.locator('#rigs button').first().click();
    await one.has('[1-9][0-9]+');
    const place = () => one.page.locator('#room').getAttribute('data-person');
    const before = await place();
    await one.page.keyboard.down('ArrowUp');
    await one.page.waitForFunction((former) => document.getElementById('room').dataset.person !== former, before);
    await one.page.keyboard.up('ArrowUp');
    assert.equal(await one.page.locator('#walk').getAttribute('aria-pressed'), 'true');
});

test('what is pressed while the connection is gone arrives later', async () => {
    const [one, two] = await Promise.all([person('#open-lobby'), person('#open-lobby')]);
    await Promise.all([one.meets(2), two.meets(2)]);
    await one.add(FLEXY);
    await two.has(1);

    one.isOut = true;
    one.cut();
    await one.page.locator('#of-lobby', { hasText: 'no answer' }).waitFor();
    await two.meets(1);
    await one.add(FLEXY);
    await two.add(FLEXY);
    await two.has(2);
    one.isOut = false;
    await Promise.all([one.has(3), two.has(3), one.meets(2)]);
});

test('a server that starts again gets the wall from whoever is there', async () => {
    const one = await person('#open-lobby');
    await one.meets(1);
    await one.add(FLEXY);
    await one.has(1);

    await stop();
    await one.page.locator('#of-lobby', { hasText: 'no answer' }).waitFor();
    await start();
    await one.meets(1);
    const { heard } = await stranger();
    assert.equal(heard[0].rows.length, 1);
});

test('a stranger puts no words onto the page of anybody', async () => {
    const one = await person('#open-lobby');
    await one.meets(1);
    await one.add(FLEXY);
    await one.has(1);

    const other = await stranger();
    await one.meets(2);
    other.say({ holds: 'come over here' });
    other.say({ rows: [{ id: 'come over here', device: 'flexy-folded-horn-hybrid', at: [0, 0] }] });
    other.say({ rows: [{ id: 'p1', device: 'come-over-here', at: [0, 0] }] });
    await one.says('cannot be built');
    assert.doesNotMatch(await one.page.locator('body').innerText(), /come.over.here/);
    assert.ok(other.heard.some(({ refused }) => refused));

    // The wall here is still the one from before, and the next change brings it back for everybody.
    await one.press('copy');
    await one.has(2);
    assert.equal(other.heard.at(-1).rows.length, 2);
    other.socket.close();
});

test('another site cannot use the lobby', async () => {
    await assert.rejects(stranger({ origin: 'https://elsewhere.invalid' }));
});

test('a private lobby lets everybody do what their link says', async () => {
    const owner = await person();
    await owner.add(FLEXY);
    await owner.has(1);
    await owner.lobby('own');
    await owner.meets(1);
    const links = [await owner.link('editor'), await owner.link('player'), await owner.link('spectator')];
    assert.equal(new Set(links).size, 3);
    // The address of the owner is that for editors, so copied it gives away no more than that.
    assert.equal(new URL(owner.page.url()).hash, links[0]);

    const [editor, player, spectator] = await Promise.all(links.map(person));
    await Promise.all([owner.meets(4), editor.has(1), player.has(1), spectator.has(1)]);
    await editor.add(FLEXY);
    await Promise.all([owner.has(2), player.has(2), spectator.has(2)]);

    await player.page.locator('#cabinet').selectOption({ index: 1 });
    assert.ok(await player.page.locator('#left').evaluate(({ inert }) => inert));
    assert.ok(await player.page.locator('#yaw').isDisabled());
    assert.ok(await player.page.locator('#quick').isHidden());
    await player.walk();
    for (const key of ['Delete', 'KeyZ', 'KeyQ', 'KeyM', 'KeyG', 'PageUp']) {
        await player.page.keyboard.press(key);
    }
    await player.says('Only editors');
    await player.stand();
    for (const id of ['back', 'clear', 'close', 'links']) {
        assert.ok(await player.page.locator(`#${id}`).evaluate(({ hidden }) => hidden), id);
    }

    // Nobody else is in the open lobby, and whoever closes the private one ends it for everybody.
    const other = await person('#open-lobby');
    await other.meets(1);
    await owner.lobby('close');
    await Promise.all([editor, player, spectator].map(({ says }) => says('has closed it')));
    await editor.add(FLEXY);
    await editor.has(3);
    assert.equal(new URL(editor.page.url()).hash, '');
    const late = await person(links[0]);
    await late.page.locator('#of-lobby', { hasText: 'not open' }).waitFor();
});

test('the links of a private lobby work again when its owner comes back', async () => {
    const owner = await person();
    await owner.lobby('own');
    await owner.meets(1);
    const link = await owner.link('player');
    await stop();
    await start();
    const player = await person(link);
    await owner.meets(2);
    await player.meets(2);

    await owner.add(FLEXY);
    await player.has(1);
    await owner.page.reload();
    await Promise.all([owner.meets(2), owner.has(1)]);
    assert.equal(await owner.link('player'), link);
    await owner.lobby('leave');
    await player.meets(1);
    await owner.lobby('own');
    await Promise.all([owner.meets(2), owner.has(1)]);
});

test('nobody builds at the door of a private lobby', async () => {
    const one = await person('#lobby-invented-key-012345678');
    await one.page.locator('#of-lobby', { hasText: 'not open' }).waitFor();
    assert.ok(await one.page.locator('#left').evaluate(({ inert }) => inert));
    await one.lobby('leave');
    await one.add(FLEXY);
    await one.has(1);
});

test('the server holds everybody to the role of their key', async () => {
    const owner = await person();
    await owner.lobby('own');
    await owner.meets(1);
    const keys = [];
    for (const role of ['player', 'spectator']) {
        keys.push((await owner.link(role)).replace('#lobby-', ''));
    }
    const [player, spectator] = await Promise.all(keys.map((key) => stranger({ door: '?private', key })));
    await owner.meets(3);
    for (const { say } of [player, spectator]) {
        say({ rows: [{ id: 'p1', device: 'flexy-folded-horn-hybrid', at: [0, 0] }] });
        say({ back: true });
        say({ close: true });
    }
    spectator.say({ at: [0, 0, 0, 0, 'stand'] });
    player.say({ at: [2, -3, 0, 0, 'stand'] });
    await owner.sees(1);
    assert.equal(await owner.page.locator('#room').getAttribute('data-others'), '2.0,-3.0,0.0');
    for (const { heard } of [player, spectator]) {
        assert.equal(heard.filter(({ refused }) => refused === 'Only an editor changes this rig').length, 2);
        assert.ok(heard.every(({ keys: given, rows }) => given === undefined && (rows ?? []).length === 0));
    }
    await owner.add(FLEXY);
    await owner.has(1);
    player.socket.close();
    spectator.socket.close();
    await owner.sees(0);
});

test('who begins to walk stands beside the others, and in sight of whoever has not turned the room', async () => {
    const watching = await person('#open-lobby');
    await watching.meets(1);
    const walking = [];
    for (const place of [1, 2]) {
        const one = await person('#open-lobby');
        await watching.meets(place + 1);
        walking.push(one);
    }
    await walking[0].walk();
    await Promise.all([watching.sees(1), walking[1].sees(1)]);
    await walking[1].walk();
    await watching.sees(2);
    const [first, second] = (await watching.page.locator('#room').getAttribute('data-others')).split(' ').map((at) => at.split(',').map(Number));
    assert.deepEqual([second[0] - first[0], second[1] - first[1]], [1, 0]);
    for (const { page } of walking) {
        assert.ok(await dots(watching.page, page) > 100, 'a figure is out of sight');
    }
});

test('everybody sees who walks, and where', async () => {
    const [one, two] = await Promise.all([person('#open-lobby'), person('#open-lobby')]);
    await Promise.all([one.meets(2), two.meets(2)]);
    // A page from before the figures says nothing after the address, and would take one for a wall.
    const former = await stranger();
    await one.meets(3);
    const place = () => two.page.locator('#room').getAttribute('data-others');
    await one.walk();
    await two.sees(1);
    const before = await place();
    await one.page.keyboard.down('ArrowUp');
    await two.page.waitForFunction((first) => document.getElementById('room').dataset.others !== first, before);
    await one.page.keyboard.up('ArrowUp');

    // Both walk, and somebody who comes later sees them as well.
    await two.walk();
    await one.sees(1);
    const late = await person('#open-lobby');
    await late.sees(2);
    await one.stand();
    await Promise.all([two.sees(0), late.sees(1)]);
    assert.ok(former.heard.length > 0 && former.heard.every((message) => !('figures' in message)));
    former.socket.close();
});
