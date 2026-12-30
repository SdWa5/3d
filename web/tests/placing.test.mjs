/** Places, turns, tips, removes and takes back while somebody walks. Needs `npm run build` before it. */
import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import { chromium } from 'playwright-core';
import { around, lying, tipped, turned, wayOf } from '../src/lying.js';
import { raised, stepped } from '../src/height.js';
import { ask, wish } from '../src/keys.js';
import { undone } from '../src/undo.js';
import { ORIGIN, respond } from './site.mjs';

const FLEXY = 'Flexy Folded Horn Hybrid';
/** The buttons of a pad by number, https://w3c.github.io/gamepad/#remapping. */
const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, View: 8, Menu: 9, up: 12, down: 13, left: 14, right: 15 };
const complaints = [];
let browser;
let page;

before(async () => {
    browser = await chromium.launch({ executablePath: process.env.CHROME });
});

afterEach(() => page?.close());

after(async () => {
    await browser?.close();
    assert.deepEqual(complaints, []);
});

async function open(options = {}) {
    page = await browser.newPage({ viewport: { width: 1280, height: 800 }, ...options });
    page.on('console', (message) => message.type() === 'error' && complaints.push(message.text()));
    page.on('pageerror', (error) => complaints.push(String(error)));
    page.setDefaultTimeout(30_000);
    await page.addInitScript(() => {
        window.pad = { id: 'Pad', index: 0, connected: false, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0 })) };
        navigator.getGamepads = () => [window.pad.connected ? window.pad : null];
    });
    await page.context().route('**/*', respond);
    await page.goto(ORIGIN + '/');
    await page.locator('#devices button').first().waitFor();
}

/** On a phone the bar with the figures can be closed. */
const items = (count) => page.locator('#totals', { hasText: count === 0 ? /^(Empty|0 items)/ : new RegExp(`^${count} items?,`) }).waitFor({ state: 'attached' });
const held = (name) => page.locator(`#slots[data-held^="${name}"]`).waitFor();
/** What the hand would place, once it is as wanted, or null when it is empty. */
async function offer(isWanted = () => true) {
    for (let tries = 0; tries < 200; tries += 1) {
        const now = JSON.parse(await page.locator('#room').getAttribute('data-offer') ?? 'null');
        if (isWanted(now)) {
            return now;
        }
        await page.waitForTimeout(50);
    }
    throw new Error(`the hand never offered what ${isWanted} wants`);
}
/** Waits for a number in a field of the selected item. */
const shows = (field, value) => page.waitForFunction(([id, wanted]) => Math.abs(document.getElementById(id).valueAsNumber - wanted) < 0.006, [field, value]);
const selected = (id) => page.waitForFunction((wanted) => document.getElementById('cabinet').value === wanted, id);
const aims = (id) => page.waitForFunction((wanted) => document.getElementById('room').dataset.aimed === wanted, id);
/** Until PHP has answered everything. The fields show an edit before that. */
const settled = () => page.waitForFunction(() => document.getElementById('room').dataset.open === '0');
/** Presses a button of the game pad. */
const press = async (name, milliseconds = 90) => {
    for (const [value, wait] of [[1, milliseconds], [0, 120]]) {
        await page.evaluate(([at, to]) => { window.pad.buttons[at].value = to; }, [PAD[name], value]);
        await page.waitForTimeout(wait);
    }
};
const connectPad = () => page.evaluate(() => {
    window.pad.connected = true;
    window.dispatchEvent(new Event('gamepadconnected'));
});
const values = (...ids) => page.evaluate((names) => names.map((id) => document.getElementById(id).valueAsNumber), ids);
const click = async (button) => {
    await page.mouse.down({ button });
    await page.mouse.up({ button });
};

test('the box around an item follows how it lies, and a row tells that', () => {
    const size = [0.6, 1, 0.8];
    const near = (way, expected) => around(way, size).forEach((value, axis) => assert.ok(Math.abs(value - expected[axis]) < 1e-6, `${value}`));
    near({ yaw: 0, pitch: 0, roll: 0 }, size);
    near({ yaw: 90, pitch: 0, roll: 0 }, [1, 0.6, 0.8]);
    near({ yaw: 0, pitch: 0, roll: 90 }, [0.8, 1, 0.6]);
    near({ yaw: 45, pitch: 0, roll: 0 }, [1.6 / Math.SQRT2, 1.6 / Math.SQRT2, 0.8]);
    assert.deepEqual(wayOf({ device: 'any', yaw_deg: 15 }), { yaw: 15, pitch: 0, roll: 0 });
    assert.deepEqual(wayOf(lying({ yaw: 15, pitch: -5, roll: 90 })), { yaw: 15, pitch: -5, roll: 90 });
});

test('a key asks once, only those that lift go on, and who types in a field keeps it', () => {
    const event = (key, code, more = {}) => ({ key, code, target: { matches: () => false }, ctrlKey: false, altKey: false, metaKey: false, repeat: false, ...more });
    assert.deepEqual([wish(event('g', 'KeyG')), wish(event('Delete', 'Delete')), wish(event('PageUp', 'PageUp'))], ['hang', 'remove', 'raise']);
    // Z is elsewhere on a German keyboard, and the shortcuts of the browser stay with it.
    assert.equal(wish(event('z', 'KeyY', { ctrlKey: true })), 'back');
    assert.equal(wish(event('m', 'KeyM', { ctrlKey: true })), undefined);
    assert.equal(wish(event('m', 'KeyM', { altKey: true })), undefined);
    assert.equal(wish(event('Delete', 'Delete', { target: { matches: () => true } })), undefined);
    const asked = (what, repeat) => ask({ repeat }, what, (...said) => said);
    assert.deepEqual([asked('remove', false), asked('remove', true)], [['remove', undefined], undefined]);
    assert.deepEqual([asked('raise', false), asked('raise', true)], [['raise', undefined], ['raise', true]]);
});

test('an item tipped over lies on the side one sees, and four times brings it back', () => {
    const upright = { yaw: 0, pitch: 0, roll: 0 };
    assert.deepEqual(tipped(upright, [1, 0]), { yaw: 0, pitch: 0, roll: 90 });
    assert.deepEqual(tipped(upright, [-1, 0.2]), { yaw: 0, pitch: 0, roll: 270 });
    for (const to of [[1, 0], [0, 1], [-0.8, 0.6]]) {
        // Its top points there, also when it was turned before.
        for (const yaw of [0, 90, 180, 270]) {
            const way = tipped({ ...upright, yaw }, to);
            const [x, y, z] = turned(way, [0, 0, 1]);
            assert.ok(x * to[0] + y * to[1] > 0.7 && Math.abs(z) < 1e-6, JSON.stringify({ to, yaw, way }));
            let back = way;
            for (let times = 0; times < 3; times += 1) {
                back = tipped(back, to);
            }
            assert.deepEqual(back, { ...upright, yaw });
        }
    }
});

test('up lifts what stands, and down sets it on what is below', () => {
    assert.deepEqual([[0, 1], [0.914, 1], [1.52, 1], [1.52, -1], [1.6, -1], [0.295, 1], [0.3, 4]].map((one) => stepped(...one)), [0.05, 0.95, 1.55, 1.45, 1.55, 0.35, 0.5]);

    const item = (id, x, low, high, foot = 0) => ({ id, position_m: [x, 0, low + foot], box: { min: [x - 0.3, -0.4, low], max: [x + 0.3, 0.4, high] } });
    // Two of the same height, and p3 hangs above the second one. On p4, which hangs too, nothing comes to stand.
    const wall = (low) => [item('p1', 0, 0, 0.7), item('p2', 2, 0, 0.7), item('p3', 2, low, low + 1), item('p4', 2, 0.72, 0.8), item('p5', 2, 3, 4)];
    const hangs = (id) => ['p3', 'p4'].includes(id);
    const go = (steps, low, fly = { id: 'truss', height_m: low }) => raised({ id: 'p3', fly }, steps, wall(low), hangs);
    assert.deepEqual(go(1, 0, undefined), { fly: { id: 'truss', height_m: 0.05 } });
    assert.deepEqual(go(2, 1, { id: 'left', height_m: 1 }), { fly: { id: 'left', height_m: 1.1 } });
    assert.deepEqual(go(-1, 1), { fly: { id: 'truss', height_m: 0.95 } });
    // However far one step goes, it ends on the top under it, not on the one far above.
    for (const [steps, low] of [[-1, 0.75], [-9, 1], [-1, 0.7]]) {
        assert.deepEqual(go(steps, low), { fly: undefined, on: 'p2' }, `${steps} from ${low}`);
    }
    // Below that top already, there is only the floor.
    assert.deepEqual(go(-1, 0.6), { fly: { id: 'truss', height_m: 0.55 } });
    assert.deepEqual(go(-1, 0.05), { fly: undefined, on: 'floor' });
    assert.equal(raised({ id: 'p3' }, -1, wall(0.7), hangs), null);
    // One that lies has its foot further up, and still goes by whole steps from the floor and back onto it.
    const lying = (low) => [item('p1', 0, low, low + 0.6, 0.2955)];
    assert.equal(raised({ id: 'p1' }, 1, lying(0), hangs).fly.height_m, 0.3455);
    assert.equal(raised({ id: 'p1', fly: { id: 'truss', height_m: 0.3955 } }, -1, lying(0.1), hangs).fly.height_m, 0.3455);
    assert.deepEqual(raised({ id: 'p1', fly: { id: 'truss', height_m: 0.3455 } }, -1, lying(0.05), hangs), { fly: undefined, on: 'floor' });
});

test('undo takes back one change and leaves what others have done since', () => {
    const [sub, top, other] = [{ id: 'a', at: [0, 0] }, { id: 'b', at: [0, 0], on: 'a' }, { id: 'c', at: [3, 0] }];
    const moved = { ...sub, at: [1, 0] };
    const fallen = { id: 'b', at: [0, 0] };
    // A support comes first, however the rows stood.
    assert.deepEqual(undone([fallen, moved, other], [sub, top], [fallen, moved]), [sub, top, other]);
    // Somebody else has moved it again, so it stays there.
    const elsewhere = { ...sub, at: [5, 0] };
    assert.deepEqual(undone([elsewhere, fallen], [sub, fallen], [moved, fallen]), [elsewhere, fallen]);
    // What was added goes, what was removed comes back.
    assert.deepEqual(undone([sub, other], [sub], [sub, other]), [sub]);
    assert.deepEqual(undone([other], [sub, top], []), [sub, top, other]);
    assert.throws(() => undone([sub], [sub, top, { id: 'd', at: [0, 0], on: 'b' }], [sub, top]), /somebody has removed what it stood on/);
});

test('somebody who walks places what the hand holds where it shows, turns and tips it, removes and takes back', async () => {
    await open();
    await page.locator('#walk').click();
    await held('Empty hand');
    assert.equal(await page.locator('#slots button').count(), 10);
    assert.equal(await page.locator('#quick').isVisible(), false);
    await page.locator('#hand').waitFor();
    // The empty hand shows nothing and places nothing. The next press comes after a double click could have ended.
    await page.waitForTimeout(500);
    await click('right');
    await items(0);
    assert.equal(await offer(), null);

    await page.keyboard.press('1');
    const first = await offer((now) => now !== null);
    assert.ok(first.free);
    first.at.forEach((value) => assert.ok(Math.abs(value * 4 - Math.round(value * 4)) < 1e-6, `${first.at} is not on the grid`));
    await click('right');
    await items(1);
    // Aimed at the front of it, the next one stands before it. It is turned and tipped over first.
    await page.keyboard.press('r');
    await offer((now) => now?.yaw === 90);
    await page.keyboard.press('f');
    const lying = await offer((now) => now?.roll % 180 !== 0 || now?.pitch % 180 !== 0);
    await page.waitForFunction(() => document.getElementById('room').dataset.aimed !== '');
    await click('right');
    await items(2);

    // The left button removes what one looks at, and Z and Ctrl+Z bring it back, as often as something was done.
    await page.waitForFunction(() => document.getElementById('room').dataset.aimed !== '');
    await click('left');
    await items(1);
    await page.keyboard.press('Control+z');
    await items(2);
    await page.keyboard.press('Escape');
    await page.locator('#walk[aria-pressed=false]').waitFor();
    assert.equal(await page.locator('#faults li').count(), 0);
    await page.locator('#cabinet').selectOption({ index: 2 });
    const [x, y, yaw, pitch, roll] = await values('x', 'y', 'yaw', 'pitch', 'roll');
    assert.deepEqual([yaw, pitch, roll], [lying.yaw, lying.pitch, lying.roll]);
    assert.ok(Math.hypot(x - lying.at[0], y - lying.at[1]) < 0.02, `${[x, y]} is not at ${lying.at}`);
    for (const left of [1, 0]) {
        await page.locator('#undo').click();
        await items(left);
    }
    await page.locator('#undo[disabled]').waitFor();
});

test('the empty hand selects what stands there, turns and tips it, lifts it when it hangs, and lets go', async () => {
    await open();
    await page.locator('#devices button', { hasText: FLEXY }).click();
    await items(1);
    await page.locator('#hangs').check();
    await page.locator('#height').fill('1.52');
    await page.locator('#height').press('Enter');
    await page.waitForFunction(() => document.getElementById('totals').textContent.includes('2.28 m high'));
    await page.locator('#walk').click();
    // A walk begins with nothing selected, and then these keys change nothing. The next press comes after a double click could have ended.
    await selected('');
    await page.keyboard.press('r');
    await page.waitForTimeout(500);
    await click('right');
    await selected('p1');
    assert.deepEqual(await values('yaw', 'pitch', 'roll', 'height'), [0, 0, 0, 1.52]);
    await page.mouse.wheel(0, -120);
    await shows('height', 1.55);
    await page.mouse.wheel(0, -120);
    await shows('height', 1.6);
    await page.mouse.wheel(0, 120);
    await shows('height', 1.55);
    await held('Empty hand');
    await page.keyboard.press('r');
    await shows('yaw', 90);
    await page.keyboard.press('f');
    await page.waitForFunction(() => ['pitch', 'roll'].some((id) => document.getElementById(id).valueAsNumber % 180 !== 0));

    // With a device in the hand all of it is for the hand again.
    const before = await values('yaw', 'height');
    await page.keyboard.press('1');
    await page.keyboard.press('r');
    await offer((now) => now?.yaw === 90);
    await page.mouse.wheel(0, 120);
    await page.locator(`#slots:not([data-held^="${FLEXY}"])`).waitFor();
    assert.deepEqual(await values('yaw', 'height'), before);
    await page.keyboard.press('0');
    await click('right');
    await selected('');
    await items(1);
});

test('a device comes into the hand from the list and from the wall, by number, wheel and key', async () => {
    await open();
    await page.locator('#devices button', { hasText: FLEXY }).click();
    await items(1);
    await page.locator('#walk').click();
    // What the wall is made of comes first.
    await page.keyboard.press('1');
    await held(FLEXY);
    await page.keyboard.press('9');
    const last = await page.locator('#slots').getAttribute('data-held');
    await page.mouse.move(640, 400);
    await page.mouse.wheel(0, 120);
    await held('Empty hand');
    await page.mouse.wheel(0, -120);
    await held(last);

    // E lets the mouse go and leads into the list, and the walk waits.
    await page.keyboard.press('e');
    await page.waitForFunction(() => document.activeElement.id === 'device-search');
    await page.keyboard.type('flexy');
    assert.equal(await page.locator('#walk').getAttribute('aria-pressed'), 'true');
    await page.locator('#devices button', { hasText: FLEXY }).click();
    await held(FLEXY);
    await items(1);

    // A press on a slot does the same as its number.
    await page.locator('#slots button').last().evaluate((slot) => slot.click());
    await held('Empty hand');
    await page.keyboard.press('Escape');
    await page.locator('#hand').waitFor({ state: 'hidden' });
});

test('who walks takes an item along, puts it down elsewhere or back, and it keeps how it lies', async () => {
    await open();
    await page.locator('#devices button', { hasText: FLEXY }).click();
    await items(1);
    await page.locator('#yaw').fill('15');
    await page.locator('#yaw').press('Enter');
    await settled();
    const from = await values('x', 'y', 'yaw');
    await page.locator('#walk').click();
    await page.waitForTimeout(500);
    const taken = async () => {
        await page.keyboard.press('m');
        await page.locator('#slots[data-held$="moving"]').waitFor();

        return offer((now) => now !== null);
    };
    assert.equal((await taken()).yaw, 15);
    // M, the left button and Escape put it back, and nothing is removed.
    await page.keyboard.press('m');
    await held('Empty hand');
    await aims('');
    // What was not selected before is not afterwards, so the wheel is for the slots, and what was still is.
    await selected('');
    await click('right');
    await selected('p1');
    await taken();
    await click('left');
    await held('Empty hand');
    await items(1);
    assert.deepEqual(await values('x', 'y', 'yaw'), from);

    // A walk that ends puts it back as well.
    await taken();
    await page.keyboard.press('Escape');
    await page.locator('#walk[aria-pressed=false]').waitFor();
    assert.deepEqual(await values('x', 'y', 'yaw'), from);
    await page.locator('#walk').click();
    await page.waitForTimeout(500);
    await click('right');
    await selected('p1');

    // Put down elsewhere it is the same item, turned once more on the way.
    await taken();
    await page.keyboard.down('d');
    await page.waitForTimeout(700);
    await page.keyboard.up('d');
    await page.keyboard.press('r');
    await page.waitForTimeout(300);
    const to = await offer((now) => now?.yaw === 105);
    assert.ok(to.free);
    await click('right');
    await held('Empty hand');
    await shows('yaw', 105);
    await items(1);
    const [x, y] = await values('x', 'y');
    assert.ok(Math.hypot(x - to.at[0], y - to.at[1]) < 0.02, `${[x, y]} is not at ${to.at}`);
    assert.ok(Math.hypot(x - from[0], y - from[1]) > 0.2, `${[x, y]} is where it was, ${from}`);
    await page.keyboard.press('z');
    await shows('yaw', 15);
    assert.deepEqual(await values('x', 'y', 'yaw'), from);
});

test('what stood on an item falls once that is put down elsewhere, and the wheel extends a tower', async () => {
    await open();
    await page.locator('#devices button', { hasText: FLEXY }).click();
    await items(1);
    await page.locator('#devices button', { hasText: 'Achenbach 18' }).first().click();
    await items(2);
    await page.locator('#x').fill('0');
    await page.locator('#x').press('Enter');
    await page.locator('#totals', { hasText: '1.36 m high' }).waitFor();
    await page.locator('#walk').click();
    await page.waitForTimeout(500);
    // The view goes down until the lower one is in the middle. How far a key turns it depends on the computer.
    await page.keyboard.press('1');
    const middle = () => page.locator('#room').getAttribute('data-aimed');
    for (let tries = 0; await middle() !== 'p1'; tries += 1) {
        assert.ok(tries < 30, 'the lower item was never in the middle');
        await page.keyboard.press('k', { delay: 20 });
        await page.waitForTimeout(150);
    }
    await page.keyboard.press('0');
    await held('Empty hand');
    await page.keyboard.press('m');
    assert.equal((await offer((now) => now !== null)).device, 'flexy-folded-horn-hybrid');
    await page.keyboard.down('d');
    await offer((now) => now?.at[0] > 1.2 && now.free);
    await page.keyboard.up('d');
    await page.waitForTimeout(300);
    await page.keyboard.press('Enter');
    await page.locator('#totals', { hasText: '0.76 m high' }).waitFor();
    assert.equal(await page.locator('#faults li').count(), 0);
    await page.keyboard.press('z');
    await page.locator('#totals', { hasText: '1.36 m high' }).waitFor();
    await page.keyboard.press('Escape');

    await open();
    await page.locator('#devices button', { hasText: 'Tower' }).first().click();
    await items(1);
    const [height] = await values('extend');
    await page.locator('#walk').click();
    await page.waitForTimeout(500);
    await click('right');
    await selected('p1');
    await page.mouse.wheel(0, 100);
    await shows('extend', height - 0.05);
    await page.keyboard.press('PageUp');
    await shows('extend', height);
});

test('what stands is lifted without being hung up first, and lowered it stands on what is below', async () => {
    await open();
    await page.locator('#devices button', { hasText: FLEXY }).click();
    await items(1);
    const [isUp, isDown] = [true, false].map((wanted) => () => page.waitForFunction((up) => document.getElementById('hangs').checked === up, wanted));
    // On the floor there is no way down.
    await page.keyboard.press('PageDown');
    await settled();
    await isDown();
    assert.equal(await page.locator('#height').isVisible(), false);
    const button = (what) => page.locator(`#fields [data-act=${what}]`);
    await button('raise').click();
    await isUp();
    await shows('height', 0.05);
    await button('lower').click();
    await settled();
    await isDown();
    // Pressed faster than PHP answers it is the same.
    for (const key of ['PageUp', 'PageUp', 'PageUp', 'PageDown', 'PageDown', 'PageDown', 'PageDown', 'PageUp', 'PageUp']) {
        await page.keyboard.press(key);
    }
    await settled();
    await shows('height', 0.1);
    await isUp();
    await page.keyboard.press('z');
    await shows('height', 0.05);

    // Held, a button goes on until it is let go, and lifts nothing further then.
    await button('raise').hover();
    await page.mouse.down();
    await page.waitForFunction(() => document.getElementById('height').valueAsNumber > 0.9);
    await page.mouse.up();
    await settled();
    const [high] = await values('height');
    await page.waitForTimeout(200);
    assert.deepEqual(await values('height'), [high]);

    // Another one below it holds it on its way down.
    await page.locator('#devices button', { hasText: FLEXY }).click();
    await items(2);
    await page.locator('#x').fill('0');
    await page.locator('#x').press('Enter');
    await settled();
    await page.locator('#cabinet').selectOption('p1');
    await button('lower').hover();
    await page.mouse.down();
    await isDown();
    await page.mouse.up();
    await settled();
    await page.locator('#totals', { hasText: '1.53 m high' }).waitFor();
    assert.equal(await page.locator('#faults li').count(), 0);
});

test('an item that hangs goes up and down with the view while somebody carries it', async () => {
    await open();
    await page.locator('#devices button', { hasText: FLEXY }).click();
    await items(1);
    await page.locator('#walk').click();
    await page.waitForTimeout(500);
    await click('right');
    await selected('p1');
    // It hangs as soon as it goes up. Much higher, the cross would be below it.
    const high = 0.2;
    for (let press = 0; press < 4; press += 1) {
        await page.keyboard.press('PageUp');
    }
    await shows('height', high);
    await page.keyboard.press('PageDown');
    await shows('height', high - 0.05);
    await settled();

    await page.waitForFunction(() => document.getElementById('room').dataset.aimed !== undefined);
    await page.keyboard.press('m');
    const low = await offer((now) => now !== null);
    assert.ok(Math.abs(low.at[2] - high + 0.05) < 0.02, `${low.at[2]} is not where it hung, ${high - 0.05}`);
    await page.keyboard.down('i');
    const up = await offer((now) => now?.at[2] > low.at[2] + 0.5);
    await page.keyboard.up('i');
    assert.ok(up.box.min[2] > 0.5);
    await page.waitForTimeout(200);
    const to = await offer((now) => now?.free);
    await page.keyboard.press('Enter');
    await held('Empty hand');
    await shows('height', to.at[2]);
    await page.waitForFunction(() => document.getElementById('hangs').checked);
    // Taken down it falls.
    await page.keyboard.press('g');
    await page.waitForFunction(() => !document.getElementById('hangs').checked);
    await settled();
    assert.equal(await page.locator('#faults li').count(), 0);
});

test('a copy in the hand lies like its original, and Alt leaves neighbours and grid alone', async () => {
    await open();
    await page.locator('#devices button', { hasText: FLEXY }).click();
    await items(1);
    await page.locator('#yaw').fill('30');
    await page.locator('#yaw').press('Enter');
    await settled();
    await page.locator('#walk').click();
    await aims('');
    await page.keyboard.press('q');
    await held(FLEXY);
    const onGrid = ({ at }) => at.slice(0, 2).every((value) => Math.abs(value * 4 - Math.round(value * 4)) < 1e-6);
    const copy = await offer((now) => now !== null);
    assert.equal(copy.yaw, 30);
    // A key turns the view for as long as it is down, on a slow machine past everything. The mouse turns it by its way.
    const { x, y } = await page.locator('#walk').boundingBox();
    await page.mouse.move(x + 20, y + 10);
    await page.mouse.move(x + 100, y + 10, { steps: 4 });
    const place = await offer((now) => now && onGrid(now) && now.at[0] > copy.at[0] + 0.6);
    await page.keyboard.down('Alt');
    const loose = await offer((now) => now && !onGrid(now));
    assert.ok(Math.hypot(loose.at[0] - place.at[0], loose.at[1] - place.at[1]) < 1);
    await page.keyboard.up('Alt');
    await offer((now) => now && onGrid(now));
});

test('the keys do beside a walk what they do in it', async () => {
    await open();
    await page.locator('#devices button', { hasText: FLEXY }).click();
    await items(1);
    await selected('p1');
    await page.keyboard.press('q');
    await items(2);
    await selected('p2');
    await page.keyboard.press('g');
    await page.waitForFunction(() => document.getElementById('hangs').checked);
    await settled();
    await page.keyboard.press('PageUp');
    await shows('height', 0.05);
    await page.keyboard.press('PageDown');
    await page.waitForFunction(() => !document.getElementById('hangs').checked);
    await settled();
    await page.keyboard.press('Delete');
    await items(1);
    await selected('');
    // With nothing selected they do nothing.
    for (const key of ['Delete', 'Backspace', 'q', 'g', 'm', 'PageUp']) {
        await page.keyboard.press(key);
    }
    await settled();
    await items(1);
    // The box takes no letters, a field does.
    await page.locator('#cabinet').selectOption('p1');
    await page.locator('#hangs').check();
    await page.keyboard.press('r');
    await shows('yaw', 90);
    await page.locator('#yaw').focus();
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Escape');
    await items(1);
});

test('a game pad selects, moves, copies, hangs, lifts and removes beside a walk', async () => {
    await open();
    for (const count of [1, 2, 3, 4]) {
        await page.locator('#devices button', { hasText: FLEXY }).click();
        await items(count);
    }
    await page.locator('#cabinet').selectOption('');
    assert.equal(await page.locator('#cross').isVisible(), false);
    await connectPad();
    // From above the cross is on the second of them. With nothing selected nothing is removed.
    await page.locator('[data-view=plan]').click();
    await press('B');
    await page.locator('#cross').waitFor();
    await items(4);
    await press('A');
    await selected('p2');
    await press('A');
    await selected('');
    await press('A');
    await selected('p2');
    const from = await values('x', 'y');
    await page.evaluate((at) => { window.pad.buttons[at].value = 1; }, PAD.A);
    await page.waitForTimeout(100);
    await page.evaluate(() => { window.pad.axes = [0.8, 0, 0, 0]; });
    await page.waitForTimeout(500);
    await page.evaluate(() => { window.pad.axes = [0, 0, 0, 0]; });
    await page.waitForTimeout(100);
    await page.evaluate((at) => { window.pad.buttons[at].value = 0; }, PAD.A);
    await page.waitForFunction((x) => document.getElementById('x').valueAsNumber > x + 0.2, from[0]);
    await selected('p2');
    await press('View');
    await shows('x', from[0]);

    await press('up', 600);
    await page.waitForFunction(() => document.getElementById('hangs').checked);
    await settled();
    await press('RB');
    await page.waitForFunction(() => !document.getElementById('hangs').checked);
    await settled();
    await press('LB');
    await shows('height', 0.05);
    const hold = (value) => page.evaluate(([at, to]) => { window.pad.buttons[at].value = to; }, [PAD.LB, value]);
    await hold(1);
    await page.waitForFunction(() => document.getElementById('height').valueAsNumber > 0.15);
    await hold(0);
    await page.waitForTimeout(120);
    await settled();
    await press('Y');
    await items(5);
    await selected('p5');
    await press('B');
    await items(4);
    // The triggers move the view and remove nothing.
    await press('RT');
    await press('LT');
    await items(4);

    // In a walk holding Y takes along what one looks at.
    await press('Menu');
    await page.locator('#hand').waitFor();
});

test('a game pad places, removes, chooses, tips and takes back, and holding the cross down fills the screen', async () => {
    await open();
    await connectPad();
    await page.locator('#walk').click();
    await held('Empty hand');
    await press('RB');
    await offer((now) => now !== null);
    const chosen = await page.locator('#slots').getAttribute('data-held');
    await press('X');
    await offer((now) => now?.yaw === 90);
    await press('right');
    await offer((now) => now?.pitch !== 0 || now?.roll !== 0);
    await press('left');
    await offer((now) => now?.pitch === 0 && now?.roll === 0);
    await press('LT');
    await items(1);
    await press('up');
    await held('Empty hand');
    await page.waitForFunction(() => document.getElementById('room').dataset.aimed !== undefined);
    await press('Y');
    await held(chosen);
    await press('RT');
    await items(0);
    await press('View');
    await items(1);
    // Held, Y takes the item itself along, and once more puts it back.
    await press('Y', 600);
    await page.locator('#slots[data-held$="moving"]').waitFor();
    await press('Y', 600);
    await page.locator('#slots[data-held$="kg"]').waitFor();
    // Afterwards nothing is selected, as before. So the wheel is for the slots, and the empty hand can select and turn it.
    await press('up');
    await selected('');
    await press('LT');
    await page.waitForFunction(() => document.getElementById('cabinet').value !== '');
    await press('X');
    await page.waitForFunction(() => document.getElementById('yaw').valueAsNumber === 180);

    const isFull = (wanted) => page.waitForFunction((full) => document.body.classList.contains('full') === full, wanted);
    await press('down', 700);
    await isFull(true);
    assert.equal(await page.locator('#help').isVisible(), false);
    await press('down', 700);
    await isFull(false);
    assert.equal(await page.locator('#walk').getAttribute('aria-pressed'), 'true');
});

test('fingers have a button for everything a hand does', async () => {
    await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const act = (what) => page.locator(`#presses [data-act=${what}]`);
    await page.locator('#walk').tap();
    await held('Empty hand');
    assert.deepEqual([await act('place').isDisabled(), await act('select').isDisabled()], [true, false]);
    assert.equal(await act('turn').isVisible(), false);
    await page.locator('#slots button').first().tap();
    await offer((now) => now !== null);
    await act('turn').tap();
    await offer((now) => now?.yaw === 90);
    await act('tip').tap();
    await offer((now) => now?.pitch !== 0 || now?.roll !== 0);
    await act('place').tap();
    await items(1);
    // One tap has the empty hand and what the cross is on, and the next one lets go of that.
    await page.waitForFunction(() => document.getElementById('room').dataset.aimed === 'p1');
    await selected('');
    await act('select').tap();
    await held('Empty hand');
    await selected('p1');
    await act('select').tap();
    await selected('');
    await act('select').tap();
    await selected('p1');
    await act('turn').tap();
    await page.waitForFunction(() => document.getElementById('yaw').valueAsNumber === 180);
    await act('raise').tap();
    await page.waitForFunction(() => document.getElementById('hangs').checked);
    assert.equal(await act('move').innerText(), 'Move');
    await act('move').tap();
    await page.locator('#slots[data-held$="moving"]').waitFor();
    assert.deepEqual([await act('move').innerText(), await act('place').isDisabled()], ['Put back', false]);
    await act('move').tap();
    await held('Empty hand');
    for (const left of [1, 1, 0]) {
        await act('back').tap();
        await items(left);
    }
});

test('a button that a finger holds goes on lifting and lowering, and "Crouch" lies down', async () => {
    await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const act = (what) => page.locator(`#presses [data-act=${what}]`);
    // A browser ends every touch with a click, also a long one.
    const hold = async (what, isEnough) => {
        for (const [name, wait] of [['pointerdown', isEnough], ['pointerup'], ['click']]) {
            await act(what).dispatchEvent(name, { pointerType: 'touch' });
            await wait?.();
        }
    };
    const does = (what) => page.waitForFunction((wanted) => document.getElementById('room').dataset.doing === wanted, what);
    const hangs = (wanted) => page.waitForFunction((is) => document.getElementById('hangs').checked === is, wanted);

    await page.locator('#devices button', { hasText: FLEXY }).tap();
    await items(1);
    await page.locator('#walk').tap();
    await held('Empty hand');
    await act('select').tap();
    await selected('p1');
    await hold('raise', () => page.waitForFunction(() => document.getElementById('height').valueAsNumber > 0.4));
    await hold('lower', () => hangs(false));
    await settled();
    // Neither of them went on or pressed once more.
    await act('raise').tap();
    await hangs(true);
    await shows('height', 0.05);
    // As low as it hangs it can still be tipped, on every side.
    const lies = () => page.evaluate(() => ['pitch', 'roll'].map((id) => document.getElementById(id).value).join());
    const sides = [await lies()];
    for (let tips = 0; tips < 4; tips += 1) {
        await act('tip').tap();
        await page.waitForFunction((was) => ['pitch', 'roll'].map((id) => document.getElementById(id).value).join() !== was, sides.at(-1));
        await settled();
        sides.push(await lies());
    }
    assert.deepEqual([sides[0], new Set(sides).size], [sides[4], 4], sides.join(' '));
    assert.equal(await page.locator('#status').textContent(), '');

    await hold('low', () => does('lie'));
    await page.waitForTimeout(200);
    await does('lie');
    await act('low').tap();
    await does('crouch');
});

test('the lists below a walk begin low, and their edge goes wherever a finger drags it', async () => {
    await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const height = (id) => page.locator(`#${id}`).evaluate((part) => part.offsetHeight);
    const drag = async (to) => {
        const edge = await page.locator('.edge:not([hidden])').boundingBox();
        await page.mouse.move(edge.x + edge.width / 2, edge.y + edge.height / 2);
        await page.mouse.down();
        await page.mouse.move(edge.x + edge.width / 2, to, { steps: 3 });
        await page.mouse.up();
    };
    const beside = await height('left');
    await page.locator('#walk').tap();
    await page.locator('#hand:not([hidden])').waitFor();
    const low = await height('left');
    assert.ok(Math.abs(low - 0.25 * 844) < 2, `${low}`);
    await drag(400);
    const high = await height('left');
    assert.ok(high > low + 100, `${high} is not much more than ${low}`);
    await drag(820);
    assert.equal(await height('left'), 96);
    // As far up as it goes, the room still has a place for every button, which the test below looks at.
    await drag(0);
    assert.ok(await height('left') > high);
    assert.equal(await height('view'), 224);
    // Beside the walk it is as it was, and the next walk remembers.
    const walking = await height('left');
    await page.locator('#walk').tap();
    await page.locator('#hand').waitFor({ state: 'hidden' });
    assert.equal(await height('left'), beside);
    await page.locator('#walk').tap();
    await page.locator('#hand:not([hidden])').waitFor();
    assert.equal(await height('left'), walking);
});

test('on a phone of any size the buttons of the hand stay in the room and off the cross', async () => {
    await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await page.locator('#walk').tap();
    await page.locator('#slots button').first().tap();
    // Also with the lists dragged up as far as they go, in the last ones.
    for (const [width, height, isLow] of [[390, 844], [320, 568], [360, 640], [375, 667], [412, 915], [844, 390], [568, 320], [667, 375], [390, 844, true], [320, 568, true], [412, 915, true]]) {
        await page.setViewportSize({ width, height });
        isLow && await page.evaluate(() => document.querySelector('main').style.setProperty('--walk', '2000px'));
        // The stylesheet follows at once, only the room draws itself again a moment later.
        const { room, cross, buttons } = await page.evaluate(() => {
            const box = (part) => part.getBoundingClientRect().toJSON();

            return {
                room: box(document.getElementById('room')),
                cross: box(document.getElementById('cross')),
                buttons: [...document.querySelectorAll('#hand button')].map(box),
            };
        });
        const size = `${width} x ${height}`;
        assert.equal(buttons.length, 20, size);
        for (const button of buttons) {
            assert.ok(button.left >= room.left && button.right <= room.right && button.top >= room.top && button.bottom <= room.bottom, `${size}: ${JSON.stringify([button, room])}`);
            assert.ok(button.top >= cross.bottom || button.bottom <= cross.top, `${size}: ${JSON.stringify([button, cross])}`);
        }
    }
});
