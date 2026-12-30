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

const PORT = '8397';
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

/** Somebody without the page, who can send anything. */
async function stranger(origin = ORIGIN) {
    const socket = new WebSocket(SERVER, { headers: { Origin: origin } });
    const heard = [];
    await new Promise((resolve, reject) => {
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
    await page.context().routeWebSocket('**/live', (side) => {
        if (one.isOut) {
            side.close();

            return;
        }
        const socket = new WebSocket(SERVER, { headers: { Origin: ORIGIN } });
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
        add: (name) => page.locator('#devices button', { hasText: name }).click(),
        /** Waits until the wall has so many items. */
        has: (items) => page.locator('#totals', { hasText: new RegExp(`^${items} items?,`) }).waitFor(),
        meets: (count) => page.locator('#of-lobby', { hasText: `${count} here` }).waitFor(),
        says: (text) => page.locator('#status', { hasText: text }).waitFor(),
        items: () => page.locator('#cabinet option').evaluateAll((options) => options.map(({ value }) => value).filter(Boolean).sort()),
    });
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
    await assert.rejects(stranger('https://elsewhere.invalid'));
});
