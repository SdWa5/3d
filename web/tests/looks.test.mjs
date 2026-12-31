/** Styles, the picture of the view and full screen in the built page. Needs `npm run build` before it. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { chromium } from 'playwright-core';
import { ORIGIN, serve } from './site.mjs';

const complaints = [];
let browser;
let page;

before(async () => {
    browser = await chromium.launch({ executablePath: process.env.CHROME });
});

beforeEach(async () => {
    page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on('console', (message) => message.type() === 'error' && complaints.push(message.text()));
    page.on('pageerror', (error) => complaints.push(String(error)));
    page.setDefaultTimeout(30_000);
    await page.addInitScript(() => { navigator.getGamepads = () => []; });
    await serve(page.context());
    await page.goto(ORIGIN + '/');
    await page.locator('#devices button', { hasText: 'Flexy Folded Horn Hybrid' }).click();
    await page.locator('#totals', { hasText: /^1 item,/ }).waitFor();
});

afterEach(() => page.close());

after(async () => {
    await browser?.close();
    assert.deepEqual(complaints, []);
});

const seen = async () => (await page.locator('#room').screenshot()).toString('base64');
const style = (name) => page.locator('#style', { hasText: new RegExp(`^${name}$`) }).waitFor();
async function isFull(wanted) {
    await page.waitForFunction((full) => document.body.classList.contains('full') === full && (document.fullscreenElement !== null) === full, wanted);
    // The browser tells the page a moment after it has changed, sooner than any hand presses again.
    await page.waitForTimeout(100);
}
const menus = () => page.$$eval('header, footer, #left, #right, .edge, nav > button, #tools > :not(#full), #controls', (parts) => parts.filter((part) => part.checkVisibility()).length);
/** Whether both show the same size, from the head of a PNG. */
const size = (png) => [png.readUInt32BE(16), png.readUInt32BE(20)];

test('every style looks different, the fourth press comes back to the first, and the browser keeps the choice', async () => {
    const looks = [];
    for (const name of ['default', 'pretty', 'lines', 'comic']) {
        await style(name);
        looks.push(await seen());
        await page.keyboard.press('v');
    }
    assert.equal(new Set(looks).size, 4);
    await style('default');
    assert.ok(looks[0] === await seen(), 'something of the other styles has stayed');

    await page.locator('[data-act=style]').first().click();
    await style('pretty');
    // The fast graphics go without shadows and mirror, at once and in every style.
    const pretty = await seen();
    await page.locator('header button', { hasText: 'Settings' }).click();
    await page.locator('[name=graphics]').selectOption('fast');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[popover]:popover-open'));
    assert.notEqual(await seen(), pretty);
    await page.reload();
    await page.locator('#devices button').first().waitFor();
    await style('pretty');
});

test('the picture shows the view alone, larger than the screen, named like the wall', async () => {
    const before = await seen();
    const saved = async (act) => {
        const [download] = await Promise.all([page.waitForEvent('download'), act()]);

        return [download.suggestedFilename(), await readFile(await download.path())];
    };
    const [name, first] = await saved(() => page.keyboard.press('p'));
    assert.equal(name, 'rig.png');
    assert.equal(first.subarray(1, 4).toString(), 'PNG');
    const [width, height] = size(first);
    const room = await page.locator('#room').boundingBox();
    assert.ok(Math.max(width, height) > 2 * Math.max(room.width, room.height), `${width} x ${height}`);
    assert.ok(Math.abs(width / height - room.width / room.height) < 0.01, `${width} x ${height} for ${JSON.stringify(room)}`);
    await page.locator('#status', { hasText: 'Picture saved as rig.png' }).waitFor();
    await page.waitForFunction(() => document.getElementById('status').textContent === '');
    assert.ok(before === await seen(), 'the view is not as it was');

    // Without the frame of the selected item it is the same picture.
    await page.locator('#cabinet').selectOption('');
    await page.locator('#of-file').click();
    await page.locator('#name').fill('Hall: 2/3 "loud"');
    await page.keyboard.press('Escape');
    const [other, second] = await saved(() => page.locator('[data-act=picture]').click());
    assert.equal(other, 'Hall 2 3 loud.png');
    assert.ok(first.equals(second), 'the picture shows the frame of the selected item');
});

test('full screen leaves the room alone, with the button, B or Escape, and brings back what was there', async () => {
    const window = { x: 0, y: 0, width: 1280, height: 800 };
    await page.locator('nav [aria-controls=left]').click();
    const shown = await menus();
    for (const [begin, end] of [
        [() => page.locator('#full').click(), () => page.locator('#full').click()],
        [() => page.keyboard.press('b'), () => page.keyboard.press('b')],
        [() => page.keyboard.press('b'), () => page.keyboard.press('Escape')],
        // The browser itself ends it, such as with the back button of a phone.
        [() => page.keyboard.press('b'), () => page.evaluate(() => document.exitFullscreen())],
    ]) {
        await begin();
        await isFull(true);
        assert.equal(await menus(), 0);
        const { width, height } = await page.locator('#room').boundingBox();
        assert.ok(width >= window.width && height >= window.height, `${width} x ${height}`);
        assert.equal(await page.locator('#full').isVisible(), true);
        await end();
        await isFull(false);
        assert.equal(await menus(), shown);
    }
    assert.equal(await page.locator('#left').isVisible(), false);

    // Where the browser refuses, as on an iPhone and from a game pad, the page's own menus go all the same.
    await page.evaluate(() => { document.documentElement.requestFullscreen = () => Promise.reject(new TypeError('no')); });
    await page.keyboard.press('b');
    await page.waitForFunction(() => document.body.classList.contains('full'));
    assert.equal(await menus(), 0);
    await page.keyboard.press('Escape');
    await isFull(false);
    assert.equal(await menus(), shown);
});

test('somebody who walks goes on in full screen and after it', async () => {
    await page.locator('#walk').click();
    await page.keyboard.press('b');
    await isFull(true);
    await page.locator('#cross').waitFor();
    assert.equal(await page.locator('#slots').isVisible(), false);
    await page.keyboard.press('1');
    await page.locator('#slots').waitFor();
    await page.keyboard.press('b');
    await isFull(false);
    assert.equal(await page.locator('#walk').getAttribute('aria-pressed'), 'true');
    await page.waitForFunction(() => document.pointerLockElement?.id === 'room');
});

test('T and N open and close the side bars, R, F and Z do to the selected item what the buttons do, and a field keeps its letters', async () => {
    const visible = (id) => page.locator(`#${id}`).isVisible();
    await page.keyboard.press('t');
    await page.keyboard.press('n');
    assert.deepEqual([await visible('left'), await visible('right')], [false, false]);
    await page.keyboard.press('t');
    await page.keyboard.press('n');
    assert.deepEqual([await visible('left'), await visible('right')], [true, true]);

    const holds = (id, wanted) => page.waitForFunction(([name, value]) => document.getElementById(name).value === value, [id, wanted]);
    await page.keyboard.press('r');
    await holds('yaw', '90');
    await page.keyboard.press('f');
    await page.waitForFunction(() => Math.abs(document.getElementById('pitch').value) === 90);
    await page.keyboard.press('z');
    await holds('pitch', '0');
    await page.keyboard.press('Control+z');
    await holds('yaw', '0');

    await page.locator('#of-file').click();
    await page.locator('#name').fill('');
    await page.locator('#name').pressSequentially('brown fvtz');
    assert.equal(await page.locator('#name').inputValue(), 'brown fvtz');
    assert.deepEqual([await visible('left'), await page.locator('#style').textContent()], [true, 'default']);
    // On a keyboard without these letters their places do the same.
    await page.keyboard.press('Escape');
    await page.locator('#of-file').blur();
    await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'м', code: 'KeyV', bubbles: true })));
    await style('pretty');
});
