/** Walks through the built page with keys, a mouse, two thumbs and a made-up game pad. Needs `npm run build` before it. */
import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import { chromium } from 'playwright-core';
import { ORIGIN, respond } from './site.mjs';

const FLEXY = 'Flexy Folded Horn Hybrid';
const RIG = 'full-rig-stereo';
/** The standard layout by number, https://w3c.github.io/gamepad/#remapping. */
const STANDARD = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS', 'up', 'down', 'left', 'right'];
const complaints = [];
let browser;
let page;

before(async () => {
    browser = await chromium.launch({ executablePath: process.env.CHROME });
});

afterEach(() => page.close());

after(async () => {
    await browser?.close();
    assert.deepEqual(complaints, []);
});

/** Opens the page. The only game pad it can meet is `window.pad`, because a real one at this computer would steer it too. */
async function open(options = {}) {
    page = await browser.newPage({ viewport: { width: 1280, height: 800 }, ...options });
    page.on('console', (message) => message.type() === 'error' && complaints.push(message.text()));
    page.on('pageerror', (error) => complaints.push(String(error)));
    page.setDefaultTimeout(30_000);
    await page.addInitScript(() => {
        window.pad = { id: 'Pad', index: 1, connected: false, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 20 }, () => ({ value: 0 })) };
        navigator.getGamepads = () => [null, window.pad.connected ? window.pad : null];
    });
    await page.context().route('**/*', respond);
    await page.goto(ORIGIN + '/');
    await page.locator('#devices button').first().waitFor();
}

const pause = (milliseconds) => page.waitForTimeout(milliseconds);
const place = async () => (await page.locator('#room').getAttribute('data-person')).split(',').map(Number);
const picture = () => page.locator('#room').screenshot();
const does = (what) => page.waitForFunction((wanted) => wanted.includes(document.getElementById('room').dataset.doing), [what].flat());
/** Waits until a wall stops whoever walks. A slow computer draws a whole rig a few times a second, and the walk takes longer. */
const arrives = () => page.evaluate(() => new Promise((resolve) => {
    let [former, pictures] = ['', 0];
    const look = () => {
        const { person } = document.getElementById('room').dataset;
        pictures = person === former ? pictures + 1 : 0;
        former = person;
        pictures > 4 ? resolve() : requestAnimationFrame(look);
    };
    look();
}));
const walks = (wanted) => page.locator(`#walk[aria-pressed=${wanted}]`).waitFor();
const items = (count) => page.locator('#totals', { hasText: new RegExp(`^${count} items?,`) }).waitFor();
const middle = async () => {
    const { x, y, width, height } = await page.locator('#room').boundingBox();

    return [x + width / 2, y + height / 2];
};

/** How far somebody comes ahead, to the back of the room, and to the right while something is done. */
async function way(act) {
    const from = await place();
    await act();
    const to = await place();

    return { aside: to[0] - from[0], ahead: to[1] - from[1] };
}

/** Waits for the pictures in the slots, because drawing them leaves a slow computer no time for a step. */
const isReady = () => page.waitForFunction(() => [...document.querySelectorAll('#slots button:not(:last-child) canvas')]
    .every((picture) => picture.getContext('2d').getImageData(0, 0, 1, 1).data[3] > 0));

const holdKeys = (milliseconds, ...keys) => way(async () => {
    for (const key of keys) {
        await page.keyboard.down(key);
    }
    await pause(milliseconds);
    for (const key of keys) {
        await page.keyboard.up(key);
    }
    await pause(250);
});

async function openRig() {
    await page.locator('#rig-search').fill(RIG);
    await page.locator('#rigs button').first().evaluate((entry) => entry.click());
    await items('[1-9][0-9]*');
}

test('a press on the person walks with its eyes, with keys and mouse, and Escape ends it', async () => {
    await open();
    // Without a wall, the person stands in the middle of the view.
    const before = await picture();
    await page.mouse.move(...await middle());
    assert.equal(await page.locator('#room').getAttribute('title'), 'Click to walk, drag to move');
    await page.mouse.down();
    await page.mouse.up();
    await walks(true);
    assert.match(await page.locator('#help').innerText(), /Hold Shift\s+run/);

    await isReady();
    const walked = await holdKeys(600, 'ArrowUp');
    assert.ok(walked.ahead > 0.8 && Math.abs(walked.aside) < 0.1, JSON.stringify(walked));
    const ran = await holdKeys(600, 'ArrowDown', 'Shift');
    assert.ok(-ran.ahead > 1.4 * walked.ahead, JSON.stringify(ran));
    // A quarter to the right with the mouse, so ahead is where the right was.
    const [x, y] = await middle();
    await page.mouse.move(x, y);
    await page.mouse.move(x + 524, y, { steps: 8 });
    const turned = await holdKeys(600, 'w');
    assert.ok(turned.aside > 0.8 && Math.abs(turned.ahead) < 0.4, JSON.stringify(turned));

    await page.keyboard.press('Escape');
    await walks(false);
    assert.ok(!before.equals(await picture()));
    const still = await place();
    await page.keyboard.press('ArrowUp');
    assert.deepEqual(await place(), still);
});

test('the person is dragged, stays there when the wall changes, and stands beside another wall', async () => {
    await open();
    const start = await place();
    const [x, y] = await middle();
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y, { steps: 4 });
    await page.mouse.up();
    const moved = await place();
    assert.ok(moved[0] - start[0] > 0.2, `${start} and ${moved}`);
    await walks(false);
    await page.locator('#devices button', { hasText: FLEXY }).click();
    await items(1);
    assert.deepEqual(await place(), moved);
    page.once('dialog', (dialog) => dialog.accept());
    await openRig();
    await page.waitForFunction((former) => document.getElementById('room').dataset.person !== former, moved.map((value) => value.toFixed(2)).join());
});

test('who walks climbs a stack, crouches there without falling off, and goes on in another wall', async () => {
    await open();
    await openRig();
    await page.locator('#walk').click();
    await page.keyboard.down('ArrowUp');
    await arrives();
    await page.keyboard.press('Space');
    // Whoever hangs climbs up with the key ahead, and crouches only once they are on top.
    await does('climb');
    await page.keyboard.up('ArrowUp');
    await does('stand');
    assert.ok((await place())[2] > 1);
    await page.keyboard.press('c');
    await does('crouch');
    await page.keyboard.press('x');
    await does('lie');
    await page.keyboard.press('x');
    await does('stand');

    // As when somebody else in the lobby puts up another wall.
    await page.evaluate(() => { window.confirm = () => true; });
    await page.locator('#rig-search').evaluate((field) => { field.value = ''; field.dispatchEvent(new Event('input')); });
    await page.locator('#rigs button').nth(3).evaluate((entry) => entry.click());
    await page.waitForFunction(() => document.getElementById('loading').hidden);
    await walks(true);
    await page.locator('#fit').evaluate((button) => button.click());
    await walks(false);
});

test('the list of controls opens and closes, for the view and for the walk', async () => {
    await open();
    const help = page.locator('#help');
    assert.equal(await help.isVisible(), false);
    await page.locator('#controls summary').click();
    assert.match(await help.innerText(), /Click the person\s+walk/);
    await page.keyboard.press('h');
    assert.equal(await help.isVisible(), false);
    await page.locator('#rig-search').press('h');
    assert.equal(await help.isVisible(), false, 'a letter typed into a field is no command');
    await page.locator('#walk').click();
    assert.equal(await help.isVisible(), true);
    await page.keyboard.press('h');
    assert.equal(await help.isVisible(), false);
    await page.keyboard.press('Escape');
    await walks(false);
    assert.equal(await help.isVisible(), false);
});

test('the walk has a field of view, a speed of looking and a direction of its own, and leaves F5 to the browser', async () => {
    await open();
    await openRig();
    const set = async (values) => {
        await page.locator('[popovertarget=settings]').click();
        for (const [name, value] of Object.entries(values)) {
            await page.locator(`[name=${name}]`).evaluate((field, to) => {
                field.value = to;
                field.dispatchEvent(new Event('input', { bubbles: true }));
            }, value);
        }
        await page.keyboard.press('Escape');
    };
    const outside = await picture();
    await set({ walk: '100' });
    assert.ok(outside.equals(await picture()), 'the view beside the walk has its own');
    /** What one sees after the same look up. */
    const looksUp = async () => {
        await page.locator('#walk').click();
        const [x, y] = await middle();
        await page.mouse.move(x, y);
        await page.mouse.move(x, y - 60);
        await pause(200);
        const seen = await picture();
        await page.keyboard.press('Escape');
        await walks(false);

        return seen;
    };
    const wide = await looksUp();
    await set({ walk: '65' });
    const usual = await looksUp();
    await set({ speed: '2' });
    const fast = await looksUp();
    await set({ speed: '1', looking: 'turned' });
    const turned = await looksUp();
    assert.equal(new Set([wide, usual, fast, turned].map((seen) => seen.toString('base64'))).size, 4);
    await page.reload();
    await page.locator('#devices button').first().waitFor();
    assert.deepEqual(await page.$$eval('[name=walk], [name=speed], [name=looking]', (fields) => fields.map(({ value }) => value)), ['65', '1', 'turned']);

    await page.locator('#walk').click();
    const taken = (key) => page.evaluate((code) => !document.getElementById('room')
        .dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true })), key);
    assert.deepEqual([await taken('KeyW'), await taken('F5')], [true, false]);
});

test('two thumbs walk and look on a phone, and a tap on the right jumps', async () => {
    await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const { x, y, width, height } = await page.locator('#room').boundingBox();
    await page.touchscreen.tap(x + width / 2, y + height / 2);
    await walks(true);
    const session = await page.context().newCDPSession(page);
    const touch = (type, ...points) => session.send('Input.dispatchTouchEvent', {
        type, touchPoints: points.map(([across, down], id) => ({ x: x + across, y: y + down, id })),
    });
    const [left, right] = [[60, height - 60], [width - 160, height - 60]];
    await isReady();
    const walked = await way(async () => {
        await touch('touchStart', left, right);
        await touch('touchMove', [left[0], left[1] - 60], right);
        await pause(600);
        // Both at once, so looking around does not end the walk.
        await touch('touchMove', [left[0], left[1] - 60], [right[0] + 120, right[1]]);
        await pause(600);
        await touch('touchEnd');
        await pause(250);
    });
    assert.ok(walked.ahead > 1 && walked.aside > 0.2, JSON.stringify(walked));
    await page.touchscreen.tap(x + width - 60, y + height - 60);
    await does('fall');
    await does('stand');
    await page.locator('[data-act=low]').tap();
    await does('crouch');
    await page.locator('#walk').tap();
    await walks(false);
    assert.equal(await page.locator('[data-act=low]').isVisible(), false);
});

test('a game pad steers the view and the selected item, begins the walk and does all of it', async () => {
    await open();
    const button = (name, value, names = STANDARD) => page.evaluate(([at, to]) => { window.pad.buttons[at].value = to; }, [names.indexOf(name), value]);
    const tap = async (name, milliseconds = 90, names = STANDARD) => {
        await button(name, 1, names);
        await pause(milliseconds);
        await button(name, 0, names);
        await pause(120);
    };
    const sticks = (...axes) => page.evaluate((to) => { window.pad.axes = to; }, axes);
    const push = (axes, milliseconds) => way(async () => {
        await sticks(...axes);
        await pause(milliseconds);
        await sticks(0, 0, 0, 0);
        await pause(300);
    });
    const connect = (id) => page.evaluate((name) => {
        Object.assign(window.pad, { id: name, connected: true });
        window.dispatchEvent(new Event('gamepadconnected'));
    }, id);

    await page.locator('#devices button', { hasText: FLEXY }).click();
    await items(1);
    await connect('Pad');
    await page.locator('#status', { hasText: 'Game pad found' }).waitFor();
    assert.match(await page.locator('#help').innerText(), /Menu, three lines\s+walk/);
    await tap('down');
    assert.equal(await page.locator('#help').isVisible(), false);
    await tap('X');
    await page.waitForFunction(() => document.getElementById('yaw').value === '90');
    // It tips over to the right of who looks, however it is turned.
    await tap('right');
    await page.waitForFunction(() => Math.abs(document.getElementById('pitch').value) === 90);
    await page.waitForFunction(() => document.getElementById('status').textContent === '');
    const quiet = await picture();
    await sticks(0.1, -0.1, 0.05, 0.1);
    await pause(300);
    assert.ok(quiet.equals(await picture()), 'a stick near its middle rests');
    for (const [name, axes] of [['turns', [0, 0, 1, -1]], ['moves', [1, 0, 0, 0]]]) {
        const former = await picture();
        await push(axes, 300);
        assert.ok(!former.equals(await picture()), name);
    }

    await tap('Menu');
    await walks(true);
    await tap('down');
    await isReady();
    await push([0, 1, 0, 0], 400);
    const walked = await push([0, -1, 0, 0], 500);
    await push([0, 1, 0, 0], 500);
    // Ahead twice runs, until the stick rests.
    await pause(500);
    await sticks(0, -1, 0, 0);
    await pause(120);
    await sticks(0, 0, 0, 0);
    await pause(100);
    await push([0, 1, 0, 0], 1500);
    await pause(500);
    const from = await place();
    await sticks(0, 1, 0, 0);
    await tap('LS');
    const ran = await push([0, 1, 0, 0], 500);
    assert.ok(walked.ahead > 0.7, JSON.stringify(walked));
    assert.ok(-ran.ahead > 1.3 * walked.ahead, `${JSON.stringify(ran)} from ${from}`);
    await button('A', 1);
    await does('fall');
    await button('A', 0);
    await does('stand');
    await tap('B');
    await does('crouch');
    await tap('B', 600);
    await does('lie');
    // A lost pad does not walk on.
    await sticks(0, 1, 0, 0);
    await pause(200);
    await page.evaluate(() => { window.pad.connected = false; });
    await pause(600);
    const lost = await place();
    await pause(400);
    assert.deepEqual(await place(), lost);
    await sticks(0, 0, 0, 0);

    // The Xbox pad of 2016 as Firefox on Linux tells of it. Here it only has to be read by its own numbers.
    await connect('045e-02e0-Xbox Wireless Controller');
    await page.evaluate(() => { window.pad.buttons[5].value = 1; });
    await pause(90);
    await page.evaluate(() => { window.pad.buttons[5].value = 0; });
    await walks(process.platform !== 'linux');
});
