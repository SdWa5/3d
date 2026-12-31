/**
 * Uses the built page in a real browser, with the header the server sends. Needs `npm run build` before it.
 *
 * CHROME names the browser, as in the docs repository. No test names a weight or a size, so a spec can change without
 * a change here.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { chromium } from 'playwright-core';
import { ORIGIN, serve, SITE } from './site.mjs';

/** What the PHP of the project says about each listed rig, see answers.php. */
const ANSWERS = join(import.meta.dirname, '../../build/answers/rigs');
const FLEXY = 'Flexy Folded Horn Hybrid';
const RIG = 'full-rig-stereo';
const UNLISTED = 'ach-stereo-two-rows-low-raised-ours';
/** A scene that takes seconds to check, so there is time to press something else. */
const LONG_SCENE = 'id: "long"\nname: "Long"\nplacements:\n'
    + Array.from({ length: 1000 }, (_, index) => `  - {id: "c${index}", device: "flexy-folded-horn-hybrid", at: [${index}, 0]}\n`).join('');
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
    page.on('response', (response) => !response.ok() && complaints.push(`${response.status()} ${response.url()}`));
    page.setDefaultTimeout(30_000);
    await serve(page.context());
    await page.goto(ORIGIN + '/');
    await page.locator('#devices button').first().waitFor();
});

afterEach(() => page.close());

after(async () => {
    await browser?.close();
    assert.deepEqual(complaints, []);
});

const press = (id) => page.locator(`#${id}`).click();
const device = (name) => page.locator('#devices button', { hasText: name });
const shows = (id, start) => page.locator(`#${id}`, { hasText: new RegExp(`^${start}`) }).waitFor();
const value = (id) => page.locator(`#${id}`).evaluate((field) => field.valueAsNumber);
const faults = (count) => page.waitForFunction((wanted) => document.querySelectorAll('#faults li').length === wanted, count);
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.02, `${actual} is not about ${expected}`);

/** Waits until the wall holds so many items, and returns its figures as the page shows them. */
async function wall(items) {
    const totals = page.locator('#totals', { hasText: new RegExp(`^${items} items?,`) });
    const [, weight, width, height, depth] = (await totals.textContent()).match(/[\d.]+/g).map(Number);

    return { weight, width, height, depth };
}

/** Does something in the window of the file, which is closed otherwise. */
async function inFile(act) {
    await press('of-file');
    await act();
    await page.keyboard.press('Escape');
}
const save = () => inFile(() => press('save'));
const rename = (name) => inFile(() => page.locator('#name').fill(name));

const isOpen = (section) => page.locator(`#${section}`).evaluate((details) => details.open);
/** Opens "Suggest a rig", which is folded at first. */
async function unfold(section = 'of-stage') {
    if (!await isOpen(section)) {
        await page.locator(`#${section} summary`).click();
    }
}

/** Says how large the stage is. */
async function stage(sizes) {
    await unfold();
    for (const [field, text] of Object.entries(sizes)) {
        await page.locator(`#stage-${field}`).fill(String(text));
    }
}

/** Says how many of a speaker shall be arranged, and returns the field for it. */
async function plan(count, id = 'flexy-folded-horn-hybrid') {
    await unfold();
    const field = page.locator(`#gear input[name="${id}"]`);
    if (await field.count() === 0) {
        await page.locator('#more').selectOption(id);
    }
    await field.fill(String(count));

    return field;
}

async function set(id, text) {
    await page.locator(`#${id}`).fill(String(text));
    await page.locator(`#${id}`).press('Enter');
}

async function look(view) {
    await page.locator(`[data-view=${view}]`).click();
    await press('fit');
}

async function openRig(name = RIG) {
    await page.locator('#rig-search').fill(name);
    await page.locator('#rigs button').first().click();
}

/** What can be pressed but has no size, lies outside the window or is covered by something else. */
const missing = () => page.evaluate(() => [...document.querySelectorAll('button, input, select, summary, a, [tabindex]')]
    .filter((element) => element.checkVisibility({ visibilityProperty: true }))
    .filter((element) => {
        element.scrollIntoView({ block: 'nearest' });
        const { left, top, width, height } = element.getBoundingClientRect();

        return width === 0 || height === 0 || !element.contains(document.elementFromPoint(left + width / 2, top + height / 2));
    })
    .map((element) => element.id || element.ariaLabel || element.textContent));

const long = () => page.locator('#file').setInputFiles({ name: 'long.yaml', mimeType: 'application/yaml', buffer: Buffer.from(LONG_SCENE) });

/** Opens the long scene and returns while it is being solved. */
async function openLong() {
    await long();
    await page.locator('#loading', { hasText: 'Solving long.yaml' }).waitFor();
}

/** Holds back the next question to PHP. What it returns lets it go. */
async function holdPhp() {
    await page.evaluate(() => {
        const post = Worker.prototype.postMessage;
        Worker.prototype.postMessage = function (question) {
            window.answer = () => {
                Worker.prototype.postMessage = post;
                post.call(this, question);
            };
        };
    });

    return () => page.evaluate(() => window.answer());
}

/** Presses somewhere in the room, moves by pixels to the right and up, and lets go. */
async function push(from, right, [across, down] = [0.5, 0.5], up = 0) {
    const { x, y, width, height } = await page.locator('#room').boundingBox();
    await page.mouse.move(x + width * across + from, y + height * down);
    await page.mouse.down();
    await page.mouse.move(x + width * across + from + right, y + height * down - up, { steps: 5 });
    await page.mouse.up();
}

/** Drags what is somewhere in the room, by pixels, and returns what a field shows then. `[0.5, 0.5]` is the middle. */
async function drag(right, up, id, [across, down] = [0.5, 0.5]) {
    const before = await value(id);
    const { x, y, width, height } = await page.locator('#room').boundingBox();
    await page.mouse.move(x + width * across, y + height * down);
    await page.mouse.down();
    await page.mouse.move(x + width * across + right, y + height * down - up, { steps: 5 });
    await page.mouse.up();
    await page.waitForFunction(([name, old]) => document.getElementById(name).valueAsNumber !== old, [id, before]);

    return value(id);
}

test('the lists are there before PHP, and a bar fills while an edit waits for it', async () => {
    const held = Promise.withResolvers();
    await page.route('**/php/php.wasm', async (route) => {
        await held.promise;
        await route.fallback();
    });
    await page.addInitScript(() => {
        window.filled = [];
        new MutationObserver((changes) => changes.forEach(({ target }) => window.filled.push(target.position)))
            .observe(document, { subtree: true, attributeFilter: ['value'] });
    });
    await page.reload();
    await device(FLEXY).click();
    held.resolve();
    await wall(1);
    // Before its first value and after its last one the bar runs without an amount, which is -1.
    const filled = (await page.evaluate(() => window.filled)).filter((position) => position >= 0);
    assert.ok(filled.length > 0, `the bar moved ${filled.length} times`);
    assert.ok(filled.some((position) => position === 1), `the bar ended at ${filled.at(-1)}`);
});

test('a listed rig opens without PHP, and with a broken answer PHP solves it', async () => {
    await page.route('**/php/php.wasm', () => {});
    await page.reload();
    await openRig();
    const ready = await wall('[1-9][0-9]*');

    await page.unroute('**/php/php.wasm');
    for (const body of ['{"name": "cut o', '{}']) {
        await page.route('**/answers/rigs/**', (route) => route.fulfill({ contentType: 'application/json', body }));
        await page.reload();
        await openRig();
        assert.deepEqual(await wall('[1-9][0-9]*'), ready);
    }
});

test('speakers are arranged for a stage, and each drawing opens its own wall', async () => {
    const number = await plan(12);
    await number.press('Enter');
    assert.equal(await page.locator('#totals').textContent(), 'Empty', 'a stage without a size is not arranged');

    await stage({ width: 6, height: 3, stacks: 1 });
    await number.press('Enter');
    const walls = page.locator('#walls button');
    await walls.nth(1).waitFor();
    // Adding a device does not change a typed number, and opening a wall does. The others follow the wall.
    await device('Achenbach').click();
    await wall(1);
    assert.equal(await number.inputValue(), '12');
    assert.equal(await page.locator('#arrange').textContent(), 'Suggest with 13 speakers');
    page.once('dialog', (dialog) => dialog.accept());

    const seen = new Set();
    for (const entry of (await walls.all()).slice(0, 2)) {
        assert.equal(await entry.locator('rect').count(), 13, 'twelve speakers and the person');
        const [width, height] = (await entry.locator('small').textContent()).match(/[\d.]+/g).map(Number);
        await entry.click();
        await page.waitForFunction((name) => document.getElementById('name').value === name, (await entry.textContent()).replace(/ rig.*/, ' rig'));
        const opened = await wall(12);
        assert.ok(Math.abs(opened.width - width) < 0.06 && Math.abs(opened.height - height) < 0.06, 'the drawing says another size');
        seen.add((await page.locator('#room').screenshot()).toString('base64'));
        assert.equal(await number.inputValue(), '12');
    }
    assert.equal(seen.size, 2);
    await faults(0);
});

test('the speakers to arrange are those of the rig and whatever is added, and 0 leaves one out', async () => {
    const listed = () => page.$$eval('#gear input', (fields) => fields.map(({ name, value: number }) => `${name} ${number}`));
    assert.deepEqual(await listed(), []);
    assert.ok(await page.locator('#arrange').isDisabled());
    await unfold();
    await page.locator('#more').selectOption('skram');
    // The number is marked, so it can be typed at once.
    await page.keyboard.type('4');
    await device(FLEXY).click();
    await wall(1);
    await device('Wind Up').click();
    await wall(2);
    assert.deepEqual(await listed(), ['skram 4', 'flexy-folded-horn-hybrid 1']);
    assert.equal(await page.locator('#arrange').textContent(), 'Suggest with 5 speakers');
    assert.equal(await page.locator('#more option[value=skram]').count(), 0, 'a speaker can be added twice');
    await plan(0, 'skram');
    assert.equal(await page.locator('#arrange').textContent(), 'Suggest with 1 speaker');
    // What nobody has typed follows the rig.
    await page.locator('#cabinet').selectOption('p1');
    await press('copy');
    await wall(3);
    assert.deepEqual(await listed(), ['skram 0', 'flexy-folded-horn-hybrid 2']);
});

test('speakers that do not fit the stage are refused with a reason, and the wall stays', async () => {
    await device(FLEXY).click();
    await wall(1);
    await stage({ width: 1, height: 1, stacks: 1 });
    await plan(9);
    assert.equal(await page.locator('#arrange').textContent(), 'Suggest with 9 speakers');
    await press('arrange');
    await shows('status', 'These speakers do not fit on 1 × 1 m');
    await wall(1);
});

test('a rig takes the place of speakers being arranged, and a number typed for the next ones keeps the wall', async () => {
    await stage({ width: 6, height: 3, stacks: 1 });
    const number = await plan(12);
    const answer = await holdPhp();
    await number.press('Enter');
    // The build has solved this one, so it needs no PHP.
    await page.locator('#rigs button').first().click();
    await page.waitForFunction(() => document.getElementById('cabinet').options.length > 2);
    assert.equal(await page.locator('#walls button').count(), 0);
    await answer();

    const name = await page.locator('#name').inputValue();
    await openLong();
    await number.fill('7');
    await page.locator('#loading').waitFor({ state: 'hidden' });
    assert.deepEqual([await number.inputValue(), await page.locator('#name').inputValue()], ['7', name]);
});

test('the speakers that are arranged are those of the press, however long PHP takes', async () => {
    await stage({ width: 6, height: 3, stacks: 1 });
    const number = await plan(4);
    const answer = await holdPhp();
    // This one is still on its way, but was there first.
    await device('Achenbach').click();
    await press('arrange');
    await number.fill('7');
    await answer();
    const drawing = page.locator('#walls button').first();
    await drawing.waitFor();
    assert.equal(await drawing.locator('rect').count(), 6, 'four Flexys, one Achenbach and the person');
    assert.equal(await page.locator('#arrange').textContent(), 'Suggest with 8 speakers');
});

test('the list shows drawings of the rigs that fit the stage, and the search finds all by words', async () => {
    const entries = page.locator('#rigs button');
    const all = await entries.count();
    await page.waitForFunction((count) => document.querySelectorAll('#rigs button rect:last-child').length >= count, all);
    assert.equal(new Set(await entries.allTextContents()).size, all, 'two rigs have the same name and size');

    await stage({ width: 4 });
    const sizes = (await entries.locator('small').allTextContents()).map(parseFloat);
    assert.ok(sizes.length > 0 && sizes.length < all && sizes.every((width) => width <= 4), `${sizes}`);
    assert.match(await page.locator('#rigs').textContent(), new RegExp(`${all - sizes.length} are bigger than the stage$`));

    await page.locator('#rig-search').fill('V, lying');
    assert.match(await entries.first().textContent(), /: \d stacks?, .*V, lying/);
    await page.locator('#rig-search').fill('widest stereo image');
    assert.equal(await entries.count(), 1);
});

/** Gives the window another size. The page hides and shows its bars in the next frame. */
async function size(width, height) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => new Promise(requestAnimationFrame));
}

/** Drags the edge of the left bar by pixels to the right and up. */
async function resize(right, up) {
    const { x, y, width, height } = await page.locator('.edge[aria-controls=left]').boundingBox();
    await page.mouse.move(x + width / 2, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + width / 2 + right, y + height / 2 - up, { steps: 3 });
    await page.mouse.up();
}

test('side bars are resized, hidden and folded, and stay so', async () => {
    const width = async (id) => (await page.locator(`#${id}`).boundingBox())?.width ?? 0;
    const before = await width('left');
    await resize(60, 0);
    near(await width('left') / 100, (before + 60) / 100);
    await page.locator('.edge[aria-controls=left]').press('ArrowLeft');
    near(await width('left') / 100, (before + 36) / 100);
    assert.equal(await page.locator('.edge[aria-controls=left]').getAttribute('aria-valuenow'), String(Math.round((before + 36) / 12.8)));
    // At first only what most visits need is open, and from then on it is as somebody left it.
    const open = () => page.$$eval('#left > details, #right > details', (all) => all.filter((part) => part.open).map(({ id }) => id));
    assert.deepEqual(await open(), ['of-devices', 'of-rigs', 'of-selected', 'of-checks']);
    await page.locator('#of-stock summary').click();
    await page.locator('#of-rigs summary').click();
    await page.locator('nav [aria-controls=right]').click();
    const bars = async () => [await width('left'), await width('right'), await open()];
    const left = await bars();
    assert.equal(left[1], 0);
    assert.deepEqual(left[2], ['of-devices', 'of-selected', 'of-checks', 'of-stock']);

    // Full screen hides both for as long as it lasts.
    await press('full');
    assert.deepEqual([await width('left'), await width('right')], [0, 0]);
    await page.reload();
    assert.deepEqual(await bars(), left);

    // Safari would drag a device instead, which this browser does not do.
    const kept = await page.locator('.edge[aria-controls=left]').evaluate((edge) => edge.dispatchEvent(new MouseEvent('mousedown', { cancelable: true })));
    assert.equal(kept, false);

    // However far a bar is pulled, the drawing stays.
    await page.locator('nav [aria-controls=right]').click();
    await size(962, 540);
    await resize(600, 0);
    const room = await page.locator('#room').boundingBox();
    assert.ok(Math.min(room.width, room.height) > 100);
});

test('the room keeps its size when there is something to check, which the button of the bar shows and says', async () => {
    const bar = page.locator('nav [aria-controls=right]');
    const colour = () => bar.locator('svg').evaluate((symbol) => getComputedStyle(symbol).color);
    const calm = await colour();
    const height = async () => (await page.locator('#room').boundingBox()).height;
    const before = await height();
    await device(FLEXY).click();
    await wall(1);
    await press('copy');
    await wall(2);
    await press('tip');
    await faults(1);
    assert.equal(await height(), before);

    assert.notEqual(await colour(), calm);
    // An open bar needs no name. The button of a closed one has it, and stays where it was pressed.
    const open = await bar.boundingBox();
    await bar.click();
    const closed = await bar.boundingBox();
    assert.ok(open.width < 50 && closed.width > 100, `${open.width}, ${closed.width}`);
    assert.equal(await bar.innerText(), 'Selected, rig info, 1 to check');
});

test('the buttons of the bars stand where their bars open', async () => {
    const boxes = (...places) => Promise.all(places.map((place) => page.locator(place).boundingBox()));
    for (const [width, height] of [[1280, 800], [1024, 768]]) {
        await size(width, height);
        const [left, right, tools, room] = await boxes('nav [aria-controls=left]', 'nav [aria-controls=right]', '#tools', '#middle');
        near(left.x / 100, room.x / 100);
        near((right.x + right.width) / 100, (room.x + room.width) / 100);
        assert.ok(left.y === tools.y && right.y === tools.y, 'not in the first row');
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'wider than the window');
    }
    for (const [width, height] of [[820, 1180], [390, 844], [320, 568]]) {
        await size(width, height);
        const [tabs, view, bar] = await boxes('#tabs', '#view', '#left');
        assert.ok(tabs.y >= view.y + view.height - 1, 'not below the room');
        near((tabs.y + tabs.height) / 100, bar.y / 100);
    }
    for (const [width, height] of [[844, 390], [667, 375], [568, 320]]) {
        await size(width, height);
        const [tabs, view, bar] = await boxes('#tabs', '#view', '#left');
        near((tabs.x + tabs.width) / 100, width / 100);
        near((bar.x + bar.width) / 100, tabs.x / 100);
        assert.ok(bar.x >= view.x + view.width - 1, 'not beside the room');
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'wider than the window');
    }
});

test('where only one bar has room, four tabs show a part each on the same side', async () => {
    const tab = (name) => page.locator(`#tabs [data-tab=${name}]`);
    const parts = () => page.$$eval('#left > details, #right > details', (all) => all.filter((part) => part.getClientRects().length > 0).map(({ id }) => id));
    for (const [width, height] of [[390, 844], [844, 390]]) {
        await size(width, height);
        const places = new Set();
        for (const [name, expected] of Object.entries({
            rigs: ['of-stage', 'of-rigs'], devices: ['of-devices'], selected: ['of-selected'], rig: ['of-checks', 'of-stock'],
        })) {
            await tab(name).click();
            assert.deepEqual(await parts(), expected);
            assert.equal(await tab(name).getAttribute('aria-pressed'), 'true');
            assert.equal(await page.locator('#tabs [aria-pressed=true]').count(), 1);
            const { x, y, width: wide } = await page.locator('main > section:is(#left, #right):not([hidden])').boundingBox();
            places.add(`${x}, ${y}, ${wide}`);
        }
        assert.equal(places.size, 1, 'the bar jumps from one place to another');
        // The open one hides its bar.
        await tab('rig').click();
        assert.deepEqual(await parts(), []);
        assert.equal(await page.locator('#tabs [aria-pressed=true]').count(), 0);
        await tab('devices').click();
    }

    // Everything a suggestion needs, and what comes of it, is under one tab.
    await tab('rigs').click();
    const number = await plan(4);
    await number.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'stage-width');
    await stage({ width: 6, height: 3 });
    await number.press('Enter');
    await page.locator('#walls button').first().click();
    await page.waitForFunction(() => document.getElementById('cabinet').options.length === 5);

    // A part that was folded opens with its tab, and so do the fields with a press on an item.
    await tab('selected').click();
    await page.locator('#of-selected summary').click();
    await tab('devices').click();
    await tab('selected').click();
    assert.equal(await page.locator('#x').isVisible(), false, 'nothing is selected yet');
    await page.locator('#cabinet').selectOption('p1');
    assert.equal(await page.locator('#x').isVisible(), true);
});

test('the whole wall stays in sight when the room changes its size, until somebody moves the view', async () => {
    const picture = async () => (await page.locator('#room').screenshot()).toString('base64');
    await openRig();
    await wall('[1-9][0-9]*');
    const bars = async () => {
        await page.locator('nav [aria-controls=left]').click();
        await page.locator('nav [aria-controls=right]').click();
    };
    await bars();
    const resized = await picture();
    await press('fit');
    assert.ok(resized === await picture(), 'the resized room shows something else than the whole wall');

    await page.locator('#room').hover();
    await page.mouse.wheel(0, -500);
    await bars();
    const moved = await picture();
    await press('fit');
    assert.ok(moved !== await picture(), 'the resized room has thrown away the view');
});

test('a narrow or upright window shows one bar at a time, and the buttons for an item without one', async () => {
    const shown = () => page.$$eval('#left, #right, #quick', (elements) => elements.filter((element) => element.getClientRects().length > 0).map(({ id }) => id));
    for (const [width, height] of [[1280, 1300], [390, 844]]) {
        await size(width, height);
        assert.deepEqual(await shown(), ['left']);
    }
    // Its upper edge is dragged there, and a double click puts it back.
    const edge = page.locator('.edge[aria-controls=left][aria-orientation=horizontal]');
    const high = async () => (await page.locator('#left').boundingBox()).height;
    const before = await high();
    await resize(0, 60);
    near(await high() / 100, (before + 60) / 100);
    await edge.dblclick();
    near(await high() / 100, before / 100);
    // However far up it is pulled, the drawing stays, also at the next visit.
    await size(320, 568);
    await resize(0, 200);
    await page.reload();
    await device(FLEXY).click();
    await wall(1);
    assert.ok((await page.locator('#room').boundingBox()).height > 100);
    assert.deepEqual(await missing(), []);
    await edge.dblclick();
    await size(390, 844);
    assert.deepEqual(await shown(), ['left', 'quick']);
    await page.locator('[data-press=copy]').click();
    await wall(2);

    const { x, y, width, height } = await page.locator('#room').boundingBox();
    await look('plan');
    // Whoever drags goes on looking at the room, and only a press that selects asks for the fields.
    await drag(40, 0, 'x');
    assert.deepEqual(await shown(), ['left', 'quick']);
    await look('plan');
    await page.mouse.click(x + width / 2, y + height / 2);
    assert.deepEqual(await shown(), ['left']);
    await page.mouse.click(x + width / 2, y + height / 2);
    assert.deepEqual(await shown(), ['right']);
    const [bar, field] = await Promise.all(['right', 'x'].map((id) => page.locator(`#${id}`).boundingBox()));
    assert.ok(field.y >= bar.y && field.y + field.height <= bar.y + bar.height, 'the fields are out of sight');
    await page.locator('#tabs [data-tab=selected]').click();
    assert.deepEqual(await shown(), ['quick']);
    await page.locator('[data-press=tip]').click();
    await page.waitForFunction(() => document.getElementById('roll').value === '90');
});

test('whatever can be pressed is there, on a screen and on a phone', async () => {
    await device(FLEXY).click();
    await wall(1);
    for (const [width, height] of [[1280, 800], [844, 390], [390, 844]]) {
        await size(width, height);
        for (const button of await page.locator('nav > button:visible, #tabs button:visible').all()) {
            if ([await button.getAttribute('aria-expanded'), await button.getAttribute('aria-pressed')].includes('false')) {
                await button.click();
            }
            assert.deepEqual(await missing(), []);
        }
    }
});

test('when PHP cannot start, the page says so instead of waiting', async () => {
    // Machine code without anything in it.
    const body = Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]);
    await page.route('**/php.wasm', (route) => route.fulfill({ contentType: 'application/wasm', body }));
    await page.reload();
    await device(FLEXY).click();
    await shows('status', '.*Error');
    await page.locator('#loading').waitFor({ state: 'hidden' });
});

test('when PHP ends over a file, the page says why and goes on', async () => {
    const text = 'id: far\nname: Far\nplacements:\n  - {device: flexy-folded-horn-hybrid, at: [.inf, 0]}\n';
    await page.locator('#file').setInputFiles({ name: 'far.yaml', mimeType: 'application/yaml', buffer: Buffer.from(text) });
    await shows('status', '.*Inf and NaN cannot be JSON encoded');
    await device(FLEXY).click();
    await wall(1);
});

test('an item is dragged on the grid, with Alt off it, back to where it was, and removed', async () => {
    // The truss is wider than its distance to the person, so the middle of the plan is on it.
    await device('Truss F33').click();
    await wall(1);
    await look('plan');
    assert.equal(await drag(90, 0, 'x') % 0.25, 0);

    await look('plan');
    await page.keyboard.down('Alt');
    const off = await drag(13, 0, 'x');
    assert.notEqual(off % 0.25, 0);
    await page.keyboard.up('Alt');

    const { x, y, width, height } = await page.locator('#room').boundingBox();
    await page.mouse.move(x + width / 2, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + width / 2 + 90, y + height / 2, { steps: 5 });
    await page.mouse.move(x + width / 2, y + height / 2, { steps: 5 });
    await page.mouse.up();
    // Its turn comes after any change that the drag has asked for.
    await press('copy');
    await wall(2);
    await page.locator('#cabinet').selectOption('p1');
    assert.equal(await value('x'), off);

    await press('remove');
    await wall(1);

    await page.keyboard.down('Alt');
    await device('Truss F33').dragTo(page.locator('#room'), { targetPosition: { x: 101, y: 53 } });
    await page.keyboard.up('Alt');
    await wall(2);
    assert.notEqual(await value('x') % 0.25, 0);
});

test('a click selects an item, and a click on the selected one lets go of it, while a drag keeps it', async () => {
    const selected = () => page.locator('#cabinet').inputValue();
    await device('Truss F33').click();
    await wall(1);
    await look('plan');
    assert.equal(await selected(), 'p1');

    await page.locator('#room').click();
    assert.equal(await selected(), '');
    assert.equal(await page.locator('#x').isDisabled(), true);
    await page.locator('#room').click();
    assert.equal(await selected(), 'p1');

    const { x, y, width, height } = await page.locator('#room').boundingBox();
    await page.mouse.move(x + width / 2, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + width / 2 + 90, y + height / 2, { steps: 5 });
    await page.mouse.move(x + width / 2, y + height / 2, { steps: 5 });
    await page.mouse.up();
    assert.equal(await selected(), 'p1');
    await drag(90, 0, 'x');
    assert.equal(await selected(), 'p1');
});

test('the info button names the version and leads to the project', async () => {
    const { version } = JSON.parse(await readFile(join(import.meta.dirname, '../../composer.json'), 'utf8'));
    await page.locator('[popovertarget=about]').click();
    const text = await page.locator('#about').innerText();
    assert.ok(text.includes(`Version ${version} of 20`), text);
    assert.doesNotMatch(text, /[{}]|undefined/);
    const links = await page.locator('#about a').evaluateAll((all) => all.map(({ href }) => href));
    assert.ok(links.includes('https://sdwa5.org/') && links.includes('https://github.com/SdWa5/3d'), links.join());
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#about').isVisible(), false);
});

test('the field of view and the graphics are set, stay for the next visit and go back to the start', async () => {
    const fov = page.locator('[name=fov]');
    const graphics = page.locator('[name=graphics]');
    const room = page.locator('#room');
    /** Pixels per point, and whether edges are smooth. */
    const drawn = () => room.evaluate((canvas) => [canvas.width / canvas.clientWidth, canvas.getContext('webgl2').getContextAttributes().antialias]);
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 2, mobile: false });
    await openRig();
    await wall('[1-9][0-9]*');
    const before = await room.screenshot();
    const setTo = async (degrees, look) => {
        await page.locator('[popovertarget=settings]').click();
        await fov.fill(degrees);
        await graphics.selectOption(look);
        await page.keyboard.press('Escape');
    };
    await setTo('90', 'fast');
    assert.equal(await page.locator('#settings').isVisible(), false);
    const wide = await room.screenshot();
    assert.ok(!before.equals(wide));
    await press('fit');
    assert.ok(wide.equals(await room.screenshot()), 'another field of view has pushed the wall out of sight');
    assert.deepEqual(await drawn(), [1, true]);

    await page.reload();
    await page.locator('#devices button').first().waitFor();
    assert.deepEqual([await fov.inputValue(), await graphics.inputValue()], ['90', 'fast']);
    assert.deepEqual(await drawn(), [1, false]);

    await page.locator('[popovertarget=settings]').click();
    await page.locator('#settings [type=reset]').click();
    await page.waitForFunction(() => document.getElementById('room').width === 2 * document.getElementById('room').clientWidth);
    assert.deepEqual([await fov.inputValue(), await graphics.inputValue()], ['50', 'pretty']);
    assert.equal(await page.locator('[name=degrees]').textContent(), '50°');
});

test('info and settings lie inside the window, also on a phone', async () => {
    for (const [width, height] of [[1280, 800], [844, 390], [390, 844], [320, 640]]) {
        await size(width, height);
        for (const name of ['settings', 'about']) {
            await page.locator(`[popovertarget=${name}]`).click();
            const box = await page.locator(`#${name}`).boundingBox();
            assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height,
                `${name} in ${width} × ${height}: ${JSON.stringify(box)}`);
            await page.keyboard.press('Escape');
        }
    }
});

test('the floor is drawn up to the camera', async () => {
    const { x, y, width, height } = await page.locator('#room').boundingBox();
    const clip = { x: x + width / 2, y: y + height * 0.8, width: width / 2, height: height * 0.2 };
    const shown = await page.screenshot({ clip });
    await page.locator('#grid').uncheck();
    assert.notDeepEqual(await page.screenshot({ clip }), shown);
});

test('the grid is drawn as its box says, also when the browser brings the box back', async () => {
    await page.locator('#grid').uncheck();
    const without = await page.locator('#room').screenshot();
    await page.goto('about:blank');
    await page.goBack();
    await page.locator('#devices button').first().waitFor();
    assert.equal(await page.locator('#grid').isChecked(), false);
    assert.ok(without.equals(await page.locator('#room').screenshot()));
});

test('the room is drawn again after its graphics were lost, and as sharp as the screen when the page is zoomed', async () => {
    const room = page.locator('#room');
    const before = await room.screenshot();
    await room.evaluate((canvas) => new Promise((resolve) => {
        const graphics = canvas.getContext('webgl2').getExtension('WEBGL_lose_context');
        canvas.addEventListener('webglcontextlost', () => setTimeout(() => graphics.restoreContext()), { once: true });
        canvas.addEventListener('webglcontextrestored', () => requestAnimationFrame(resolve), { once: true });
        graphics.loseContext();
    }));
    assert.ok(before.equals(await room.screenshot()));

    const browserSession = await page.context().newCDPSession(page);
    await browserSession.send('Emulation.setDeviceMetricsOverride', { width: 640, height: 400, deviceScaleFactor: 2, mobile: false });
    await page.waitForFunction(() => {
        const { width, clientWidth } = document.getElementById('room');

        return width === 2 * clientWidth;
    });
});

test('Chrome on an iPhone may load the picture inside a model its own way', async () => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { value: 'iPhone CriOS/131 Safari/604' }));
    await page.reload();
    await device(FLEXY).click();
    await wall(1);
    assert.deepEqual(complaints, []);
});

test('a cabinet closes up to its neighbour, also from inside it', async () => {
    await device(FLEXY).click();
    const { width: wide } = await wall(1);
    await device(FLEXY).click();
    const pair = await wall(2);
    const beside = await value('x');
    await look('front');
    const { width } = await page.locator('#room').boundingBox();

    for (const share of [0.3, 0]) {
        // With Alt the hand alone decides, so this tells how wide a pixel is.
        await page.keyboard.down('Alt');
        const pixel = (await drag(200, 0, 'x', [0.5, 0.6]) - beside) / 200;
        await page.keyboard.up('Alt');

        const hand = share === 0 ? 8 : -share * wide / pixel;
        near(await drag(hand - 200, 0, 'x', [0.5 + 200 / width, 0.6]), beside);
        assert.deepEqual(await wall(2), pair);
    }
});

test('an item that was let go stays there until PHP answers, so it can be taken again at once', async () => {
    await device(FLEXY).click();
    await device(FLEXY).click();
    await wall(2);
    const beside = await value('x');
    await look('front');
    await page.keyboard.down('Alt');
    const way = await drag(150, 0, 'x', [0.5, 0.6]) - beside;

    // The other one would be in the way.
    await page.locator('#cabinet').selectOption('p1');
    await press('remove');
    await wall(1);
    await page.locator('#cabinet').selectOption('p2');
    const answer = await holdPhp();
    for (const from of [150, 0, -150]) {
        await push(from, -150, [0.5, 0.6]);
    }
    // A new one goes onto it where it is seen.
    const { width, height } = await page.locator('#room').boundingBox();
    await device(FLEXY).dragTo(page.locator('#room'), { targetPosition: { x: width * 0.5 - 300, y: height * 0.6 } });
    await answer();
    await wall(2);
    near(await value('x'), beside - 2 * way);
    await page.locator('#cabinet').selectOption('p2');
    near(await value('x'), beside - 2 * way);
});

test('an item dropped twice before PHP answers stands on the grid', async () => {
    await device('Truss F33').click();
    await wall(1);
    await set('x', 0.1);
    await look('plan');

    const answer = await holdPhp();
    await push(0, 60);
    await push(60, 40);
    await answer();
    // Its turn comes after both drops.
    await press('copy');
    await wall(2);
    await page.locator('#cabinet').selectOption('p1');
    assert.ok(await value('x') > 0.1);
    assert.equal(await value('x') % 0.25, 0);
});

test('a device stands beside what is there at its turn, also when that is told to hang right after', async () => {
    await device(FLEXY).click();
    const { width: wide } = await wall(1);
    await look('front');
    const { width, height } = await page.locator('#room').boundingBox();
    const drop = (across) => device(FLEXY).dragTo(page.locator('#room'), { targetPosition: { x: across, y: height * 0.6 } });
    // With Alt the hand alone decides, so two drops tell which place is where.
    await page.keyboard.down('Alt');
    const ends = [];
    for (const across of [100, width - 100]) {
        await drop(across);
        await wall(2);
        ends.push(await value('x'));
        await press('remove');
        await wall(1);
    }
    await page.keyboard.up('Alt');

    const answer = await holdPhp();
    await page.locator('#cabinet').selectOption('p1');
    await set('pitch', 0.1);
    // Less than half over the first one, so it goes beside it.
    await drop(100 + (-0.7 * wide - ends[0]) / (ends[1] - ends[0]) * (width - 200));
    await page.locator('#cabinet').selectOption('p1');
    await press('hangs');
    await answer();
    await wall(2);
    await page.locator('#cabinet').selectOption('p4');
    near(await value('x'), -wide);
});

test('a device dragged from the list onto a cabinet stands on it or beside it, and falls when that goes', async () => {
    await device(FLEXY).click();
    const one = await wall(1);
    await device(FLEXY).click();
    const two = await wall(2);
    near(two.width, 2 * one.width);
    near(two.height, one.height);
    await look('front');
    // A little below the middle, which is above the cabinets because of the person.
    const { width, height } = await page.locator('#room').boundingBox();
    await device(FLEXY).dragTo(page.locator('#room'), { targetPosition: { x: width * 0.5, y: height * 0.6 } });
    const three = await wall(3);
    near(three.weight, 3 * one.weight);
    near(three.width, two.width);
    near(three.height, 2 * one.height);

    // The room is turned until the right side of the stack is in front.
    await look('room');
    const { x, y } = await page.locator('#room').boundingBox();
    await page.mouse.move(x + width - 10, y + 10);
    await page.mouse.down();
    await page.mouse.move(x + width - 10 - height * 0.32, y + 10, { steps: 5 });
    await page.mouse.up();
    await device(FLEXY).dragTo(page.locator('#room'));
    const four = await wall(4);
    near(four.width, 3 * one.width);
    near(four.height, three.height);
    await press('remove');
    await wall(3);

    await page.locator('#cabinet').selectOption('p2');
    await press('remove');
    assert.deepEqual(await wall(2), two);
});

test('an item is copied, laid down, turned and tilted, also in quick succession', async () => {
    await device(FLEXY).click();
    await press('copy');
    await wall(2);
    await press('tip');
    await press('turn');
    await set('pitch', 10);
    const shown = (angles) => page.waitForFunction((wanted) => ['yaw', 'pitch', 'roll']
        .map((id) => document.getElementById(id).value).join() === wanted, angles);
    await shown('90,10,90');

    // A number that somebody still types stays, while PHP answers to the change before.
    const before = await page.locator('#totals').textContent();
    await page.evaluate(() => [['roll', 45, 'input', 'change'], ['pitch', 20, 'input']].forEach(([id, number, ...events]) => {
        document.getElementById(id).value = number;
        events.forEach((name) => document.getElementById(id).dispatchEvent(new Event(name, { bubbles: true })));
    }));
    await page.waitForFunction((former) => document.getElementById('totals').textContent !== former, before);
    assert.equal(await value('pitch'), 20);
    await page.locator('#pitch').dispatchEvent('change');
    await shown('90,20,45');
    // An arrow key held down enters number after number, and the answers to the first ones do not set it back.
    const steps = await page.evaluate(() => new Promise((resolve) => {
        const field = document.getElementById('pitch');
        const seen = [];
        new MutationObserver(() => seen.push(field.valueAsNumber) === 3 && resolve(seen)).observe(document.getElementById('cabinet'), { childList: true });
        [19, 18, 20].forEach((number) => {
            field.value = number;
            ['input', 'change'].forEach((name) => field.dispatchEvent(new Event(name, { bubbles: true })));
        });
    }));
    assert.deepEqual(steps, [20, 20, 20]);
    // One that somebody types and takes back is written again.
    await page.locator('#yaw').fill('91');
    await page.locator('#yaw').fill('90');
    await page.locator('#yaw').press('Tab');
    await press('turn');
    await shown('180,20,45');

    // A box that is ticked stays so too, or the next press would tick it once more instead of clearing it.
    const ticks = await page.evaluate(() => new Promise((resolve) => {
        const box = document.getElementById('hangs');
        const seen = [];
        new MutationObserver(() => seen.push(box.checked) === 3 && resolve(seen)).observe(document.getElementById('cabinet'), { childList: true });
        ['turn', 'hangs', 'tip'].forEach((id) => document.getElementById(id).click());
    }));
    assert.deepEqual(ticks, [true, true, true]);
});

test('a number still being typed goes to its item when another one is taken, which stays in the hand', async () => {
    await device(FLEXY).click();
    await device(FLEXY).click();
    await wall(2);
    const beside = await value('x');
    await look('front');
    await page.locator('#cabinet').selectOption('p1');
    await page.locator('#pitch').fill('20');

    const before = await page.locator('#totals').textContent();
    const { x, y, width, height } = await page.locator('#room').boundingBox();
    const [across, up] = [x + width * 0.5, y + height * 0.6];
    await page.mouse.move(across, up);
    await page.mouse.down();
    await page.mouse.move(across + 100, up, { steps: 5 });
    await page.waitForFunction((former) => document.getElementById('totals').textContent !== former, before);
    await page.mouse.move(across + 200, up, { steps: 5 });
    await page.mouse.up();
    await page.waitForFunction((former) => document.getElementById('x').valueAsNumber > former, beside);
    assert.equal(await value('pitch'), 0);
    await page.locator('#cabinet').selectOption('p1');
    assert.equal(await value('pitch'), 20);
});

test('a number typed while a copy is on its way goes to the copy, or to the item taken since', async () => {
    await device(FLEXY).click();
    for (const [items, taken] of [[2, 'p2'], [3, 'p1']]) {
        await page.locator('#cabinet').selectOption('p1');
        const answer = await holdPhp();
        await press('copy');
        if (taken === 'p1') {
            await page.locator('#cabinet').selectOption(taken);
        }
        await page.locator('#pitch').fill('20');
        await answer();
        await wall(items);
        await page.locator('#pitch').press('Tab');
        await press('turn');
        await page.waitForFunction(() => document.getElementById('yaw').valueAsNumber === 90);
        assert.equal(await page.locator('#cabinet').inputValue(), taken);
    }
    for (const [id, pitch] of [['p1', 20], ['p2', 20], ['p3', 0]]) {
        await page.locator('#cabinet').selectOption(id);
        assert.equal(await value('pitch'), pitch, id);
    }
});

test('presses do the same, however long PHP takes', async () => {
    const files = [];
    for (const held of [false, true]) {
        // The second time begins without the rig of the first.
        await page.evaluate(() => [sessionStorage, localStorage].forEach((store) => store.clear()));
        await page.goto(ORIGIN + '/');
        await rename('Mine');
        await device(FLEXY).click();
        await wall(1);
        await look('plan');
        // Every answer that is shown fills this list anew.
        await page.evaluate(() => {
            window.shown = 0;
            new MutationObserver(() => { window.shown += 1; }).observe(document.getElementById('cabinet'), { childList: true });
        });
        const answered = (count) => page.waitForFunction((wanted) => window.shown === wanted, count);
        const presses = [
            () => press('copy'),
            () => press('turn'),
            () => press('copy'),
            () => press('tip'),
            () => device('Truss F33').click(),
            () => set('pitch', 20),
            () => press('remove'),
            async () => {
                await page.locator('#cabinet').selectOption('p1');
                await set('x', -2);
            },
            () => press('turn'),
            // It hangs from the first press on, and in the end 5 cm up.
            () => page.locator('#fields [data-act=raise]').click(),
            () => page.locator('#fields [data-act=raise]').click(),
            () => page.locator('#fields [data-act=lower]').click(),
            () => press('copy'),
            // The copy hangs too, so this takes it down, and the field for its height goes at once.
            async () => {
                await press('hangs');
                await page.locator('#height').waitFor({ state: 'hidden' });
            },
            () => device(FLEXY).dragTo(page.locator('#room'), { targetPosition: { x: 101, y: 53 } }),
            async () => {
                // Neither the grid nor the view of now changes where it was dropped.
                await press('grid');
                await page.locator('[data-view=front]').click();
                await press('turn');
            },
        ];
        const answer = held && await holdPhp();
        for (const [index, act] of presses.entries()) {
            await act();
            await (held || answered(index + 1));
        }
        await (held && answer());
        await answered(presses.length);

        const download = page.waitForEvent('download');
        await save();
        files.push((await readFile(await (await download).path(), 'utf8')).replace(/^id: .*$/m, ''));
        await wall(5);
    }
    assert.equal(files[1], files[0]);
    assert.match(files[0], /id: p1\n.*\n.*at: \[-2, .*\n.*fly: .*\n.*yaw_deg: 90/);
    assert.equal(files[0].match(/fly:/g).length, 1, 'only the first one hangs');
    assert.match(files[0], /height_m: 0\.05\b/);
});

test('what was pressed before a wall is opened is done first, also when nothing comes of the opening', async () => {
    await device(FLEXY).click();
    await wall(1);
    const answer = await holdPhp();
    const download = page.waitForEvent('download');
    await press('copy');
    await rename('First');
    await save();
    page.once('dialog', (dialog) => dialog.accept());
    await long();
    // Whoever types a name keeps this wall. The file has the name from when it was asked for.
    await rename('Second');
    await press('turn');
    await answer();
    const file = await readFile(await (await download).path(), 'utf8');
    assert.equal(file.match(/device: flexy/g).length, 2);
    assert.match(file, /^name: First$/m);
    await wall(2);
    await page.waitForFunction(() => document.getElementById('yaw').valueAsNumber === 90);
    await page.locator('#loading').waitFor({ state: 'hidden' });
});

test('a typed number goes to its item before the next press counts, also where a button leaves the focus in the field', async () => {
    await device(FLEXY).click();
    await wall(1);
    // As on iOS.
    await page.evaluate(() => document.addEventListener('mousedown', (event) => event.preventDefault()));
    await page.locator('#pitch').fill('20');
    await press('copy');
    await wall(2);
    await page.locator('#x').focus();
    for (const id of ['p1', 'p2']) {
        await page.locator('#cabinet').selectOption(id);
        assert.equal(await value('pitch'), 20, id);
    }
});

test('an emptied number changes nothing, while a typed 0 counts', async () => {
    await device(FLEXY).click();
    const { height } = await wall(1);
    await set('pitch', 20);
    for (const nothing of ['', '-']) {
        await page.locator('#pitch').fill('');
        await page.locator('#pitch').pressSequentially(nothing);
        await page.locator('#pitch').press('Enter');
        assert.equal(await value('pitch'), 20, `'${nothing}'`);
    }
    await press('copy');
    assert.notEqual((await wall(2)).height, height);
    assert.equal(await value('pitch'), 20);
    await set('pitch', 0);
    await press('copy');
    await wall(3);
    assert.equal(await value('pitch'), 0);
});

test('an item stays where it is when its place is entered once more', async () => {
    await device(FLEXY).click();
    await device(FLEXY).click();
    const { height } = await wall(2);
    // Turned, it reaches into its neighbour. Moved by hand, it would go on top of it.
    await press('turn');
    await faults(1);
    assert.match(await page.locator('#totals[role=status]').textContent(), / deep, 1 to check$/, 'told without the focus');
    await set('y', '0.0');
    await press('copy');
    assert.equal((await wall(3)).height, height);
});

test('the searches find words in any order, and say when there is nothing', async () => {
    for (const [list, words] of [['device', 'horn Flexy'], ['rig', 'raised low ach ']]) {
        await page.locator(`#${list}-search`).fill(words);
        assert.ok(await page.locator(`#${list}s button`).count() > 0, words);
        await page.locator(`#${list}-search`).fill(`${words} nowhere`);
        assert.equal(await page.locator(`#${list}s`).textContent(), 'Nothing found');
    }
});

test('what was removed takes no presses any more, and no other item gets its number', async () => {
    await device(FLEXY).click();
    await wall(1);
    const answer = await holdPhp();
    await press('remove');
    await device(FLEXY).click();
    // The removed one is still to be seen.
    await page.locator('#cabinet').selectOption('p1');
    await press('turn');
    await answer();
    await shows('status', 'That item is gone');
    await wall(1);
    await page.locator('#cabinet').selectOption('p2');
    assert.equal(await value('yaw'), 0);
});

test('every control says what it does', async () => {
    await openRig();
    await wall('[1-9][0-9]*');
    // A field gets it from its label.
    const silent = await page.evaluate(() => [...document.querySelectorAll('button, input, select, summary')]
        .filter((element) => !element.closest('[title]:not([title=""])')).map((element) => element.outerHTML.slice(0, 120)));
    assert.deepEqual(silent, []);
});

test('leaving asks while a change is on its way or somebody types', async () => {
    const asks = () => page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
    assert.equal(await asks(), false);

    const answer = await holdPhp();
    await device(FLEXY).click();
    assert.equal(await asks(), true);
    await answer();
    await wall(1);
    assert.equal(await asks(), false);

    await page.locator('#pitch').fill('20');
    assert.equal(await asks(), true);
});

test('two items in one place are named, also by the button of the bar, and pressing the message selects one', async () => {
    await device(FLEXY).click();
    await press('copy');
    await wall(2);
    await press('tip');
    await faults(1);
    assert.equal((await page.locator('nav [aria-controls=right]').textContent()).trim(), 'Selected, rig info, 1 to check');
    await page.locator('#faults button').click();
    assert.equal(await page.locator('#cabinet').inputValue(), 'p1');

    // What stands cannot be lifted, so it does not land on the other one, also while PHP is still busy with it.
    await look('front');
    await page.locator('#cabinet').selectOption('p2');
    const answer = await holdPhp();
    await press('turn');
    await press('turn');
    await page.locator('#cabinet').selectOption('');
    await page.keyboard.down('Alt');
    await push(0, 0, [0.5, 0.6], 60);
    await page.keyboard.up('Alt');
    assert.equal(await page.locator('#cabinet').inputValue(), 'p2');
    await answer();
    await press('copy');
    await wall(3);
    await faults(1);
});

test('a tower is extended within its range, and what hangs moves up in the front view', async () => {
    await device('Wind Up').click();
    await set('extend', 3);
    await shows('totals', '1 item, .* 3.00 m high');
    await set('extend', 9);
    await shows('status', '.*extend_to_m 9.000');
    assert.equal(await value('extend'), 3);

    // Pressing a button enters the number too, such as the one that opens the window of the file.
    for (const [number, height] of [[9, 3], [2.5, 2.5]]) {
        await page.locator('#extend').fill(String(number));
        await press('of-file');
        if (number !== height) {
            await shows('status', '.*extend_to_m 9.000');
        }
        const download = page.waitForEvent('download');
        await press('save');
        await page.keyboard.press('Escape');
        assert.match(await readFile(await (await download).path(), 'utf8'), new RegExp(`extend_to_m: ${height}\\b`));
        // What PHP says to the number stays in front of it when it comes that late.
        await shows('status', '.*rig-.* built once more');
    }
    await press('remove');
    await wall(0);

    await device('Truss F33').click();
    const lying = await wall(1);
    await set('y', 0.123456);
    await press('hangs');
    await set('height', 0.8);
    await page.waitForFunction((height) => !document.getElementById('totals').textContent.includes(`${height} m high`), lying.height.toFixed(2));
    near((await wall(1)).height, lying.height + 0.8);
    await look('front');
    assert.deepEqual(await page.locator('nav [data-view][aria-pressed=true]').allTextContents(), ['Front']);
    const metre = 60 / (await drag(0, 60, 'height') - 0.8);
    assert.ok(metre > 0);
    // This view does not move it back or forth.
    assert.equal(await value('y'), 0.123456);
    // The floor stops it on its way down.
    const room = await page.locator('#room').boundingBox();
    await push(0, 0, [0.5, 0.5 - 60 / room.height], -400);
    await shows('totals', `1 item, .* ${lying.height.toFixed(2)} m high`);
    // The floor counts from the height it has at its turn, which can be one that was typed only just before.
    for (const [height, left] of [[1.2, 0.2], [0.5, 0]]) {
        await set('height', 0.8);
        await shows('totals', `1 item, .* ${(lying.height + 0.8).toFixed(2)} m high`);
        const answer = await holdPhp();
        await set('height', height);
        await push(0, 0, [0.5, 0.5], -metre);
        await answer();
        await page.waitForFunction((wanted) => Math.abs(document.getElementById('height').valueAsNumber - wanted) < 0.02, left);
    }

    // It goes up as well when it was told to hang only just before.
    await press('hangs');
    await shows('totals', `1 item, .* ${lying.height.toFixed(2)} m high`);
    await look('front');
    const answer = await holdPhp();
    await press('hangs');
    assert.equal(await value('height'), 0);
    await push(0, 0, [0.5, 0.72], 60);
    await answer();
    await page.waitForFunction(() => document.getElementById('height').valueAsNumber > 0.2);

    // Put up on a stand it hangs at the head by itself, so it goes up from there even if PHP has not said so yet.
    await press('hangs');
    await device('Wind Up').click();
    await wall(2);
    const [x, y, head] = [await value('x'), await value('y'), await value('extend')];
    await page.locator('#cabinet').selectOption('p2');
    await set('y', y);
    const late = await holdPhp();
    await set('x', x);
    await push(0, 0, [0.5, 0.72], 60);
    await late();
    await page.waitForFunction((height) => document.getElementById('height').valueAsNumber > height + 0.2, head);
    // Its box takes it down, and from then on it lies there.
    await press('hangs');
    const download = page.waitForEvent('download');
    await save();
    assert.match(await readFile(await (await download).path(), 'utf8'), /device: truss-f33-2m\n.*\n +'?on'?: p3\n/);
    assert.equal(await page.locator('#hangs').isChecked(), false);
});

test('what takes long shows over the room and can be cancelled, and the wall stays as it was', async () => {
    await device(FLEXY).click();
    await wall(1);
    page.once('dialog', (dialog) => dialog.accept());
    await openLong();
    const [box, room] = await Promise.all(['loading', 'room'].map((id) => page.locator(`#${id}`).boundingBox()));
    assert.ok(Math.abs(box.x + box.width / 2 - room.x - room.width / 2) < room.width / 10);
    assert.ok(Math.abs(box.y + box.height / 2 - room.y - room.height / 2) < room.height / 10);

    await press('cancel');
    await shows('status', 'Cancelled');
    await page.locator('#loading').waitFor({ state: 'hidden' });
    await press('copy');
    await wall(2);
    await press('tip');
    await faults(1);

    // Whoever works on this wall keeps it too.
    page.on('dialog', (dialog) => dialog.accept());
    for (const [work, chosen] of [
        [() => page.locator('#pitch').fill('20'), 'p2'],
        [() => page.locator('#faults button').click(), 'p1'],
        [() => page.locator('#cabinet').selectOption('p2'), 'p2'],
    ]) {
        await openLong();
        await work();
        await page.locator('#loading').waitFor({ state: 'hidden' });
        assert.equal(await page.locator('#cabinet').inputValue(), chosen);
    }
    assert.equal(await value('pitch'), 20);
});

test('a rig whose models are on their way is ended as quickly', async () => {
    const held = [];
    await page.route('**/models/*', (route) => { held.push(route); });
    await openRig();
    await page.locator('#loading', { hasText: 'Loading models' }).waitFor();
    await press('cancel');
    await page.locator('#loading').waitFor({ state: 'hidden', timeout: 1000 });
    await shows('status', 'Cancelled');

    // Models that arrive late say nothing about the wall that is being solved by then.
    await openLong();
    assert.ok(held.length > 0);
    await Promise.all(held.map((route) => route.fallback()));
    await page.waitForFunction(() => performance.getEntriesByType('resource').some(({ name }) => name.includes('/models/')));
    await shows('doing', 'Solving long.yaml');
    assert.equal(await page.locator('#totals').textContent(), 'Empty');
});

test('whatever is pressed next takes the place of a wall still being solved', async () => {
    await page.evaluate(() => {
        const totals = document.getElementById('totals');
        window.seen = [];
        new MutationObserver(() => window.seen.push(totals.textContent)).observe(totals, { childList: true });
    });
    await device(FLEXY).click();
    await wall(1);

    // Whether to discard the wall is asked once, and an unanswered second question would keep it.
    page.once('dialog', (dialog) => dialog.accept());
    await openLong();
    await openRig();
    await page.waitForFunction(() => document.getElementById('name').value !== '');
    const opened = parseInt(await page.locator('#totals').textContent(), 10);

    // A device goes to the wall that is visible.
    await openLong();
    await device(FLEXY).click();
    await wall(opened + 1);
    await page.locator('#loading').waitFor({ state: 'hidden' });
    assert.deepEqual((await page.evaluate(() => window.seen)).map((text) => parseInt(text, 10)), [1, opened, opened + 1]);
});

test('a repeated rig press keeps one read and a local file supersedes it', async () => {
    const held = [];
    await page.route('**/scenes/**', (route) => { held.push(route); });
    await openRig(UNLISTED);
    await page.locator('#loading').waitFor();
    await openRig(UNLISTED);
    const text = 'id: local\nname: Local\nplacements:\n  - {device: flexy-folded-horn-hybrid, at: [0, 0]}\n';
    await page.locator('#file').setInputFiles({ name: 'local.yaml', mimeType: 'application/yaml', buffer: Buffer.from(text) });
    await wall(1);
    assert.equal(held.length, 1);
    assert.equal(await page.locator('#name').inputValue(), 'Local');
});

test('a rig opens without a fault, and the saved file opens as the same wall', async () => {
    // A name alone is nothing to discard. The question would go unanswered and keep the empty wall.
    await rename('Mine');
    await openRig();
    const opened = await wall('[1-9][0-9]*');
    assert.ok(opened.weight > 0);
    await faults(0);

    await rename('Main stage');
    const download = page.waitForEvent('download');
    await save();
    const file = await download;
    assert.equal(file.suggestedFilename(), 'Main stage.yaml');
    await shows('status', 'Main stage.yaml built once more: no floating or overlap faults reported');
    await page.locator('#file').setInputFiles(await file.path());
    await page.waitForFunction(() => document.getElementById('status').textContent === '');
    assert.deepEqual(await wall('[1-9][0-9]*'), opened);
});

test('a name typed while the file is written is not lost without a question', async () => {
    await device(FLEXY).click();
    await wall(1);
    await page.evaluate(() => {
        document.getElementById('save').click();
        setTimeout(() => {
            const name = document.getElementById('name');
            name.value = 'Another';
            name.dispatchEvent(new Event('input'));
        });
    });
    await shows('status', '.* built once more');
    const asked = page.waitForEvent('dialog').then((dialog) => dialog.dismiss());
    await openRig();
    await asked;
    assert.equal(await page.locator('#name').inputValue(), 'Another');
});

test('PHP in the page solves the listed rigs like the PHP of the project', async () => {
    const names = JSON.parse(await readFile(join(SITE, 'answers/listed.json'), 'utf8')).map(({ file }) => file);
    const solved = await page.evaluate(async (left) => {
        const answers = {};
        await Promise.all(Array.from({ length: navigator.hardwareConcurrency }, async () => {
            const worker = new Worker('/worker.js', { type: 'module' });
            for (let name = left.pop(); name; name = left.pop()) {
                const text = await (await fetch(`/scenes/${name}.yaml`)).text();
                answers[name] = await new Promise((resolve) => {
                    worker.onmessage = ({ data }) => {
                        // Before its answer it tells how far its start is.
                        if (data.ready === undefined && data.loaded === undefined) {
                            resolve(JSON.stringify(data));
                        }
                    };
                    worker.postMessage({ action: 'open', text });
                });
            }
        }));

        return answers;
    }, names);

    // Both take sine and cosine from another library, which differ in the last digit.
    const rounded = (text) => JSON.parse(text, (key, value) => (typeof value === 'number' ? Number(value.toFixed(6)) + 0 : value));
    for (const name of names) {
        assert.deepEqual(rounded(solved[name]), rounded(await readFile(join(ANSWERS, `${name}.json`), 'utf8')), name);
    }
});

test('what hangs on its side goes to the height that is typed, also with a comma', async () => {
    await device(FLEXY).click();
    await wall(1);
    await press('tip');
    await page.waitForFunction(() => document.getElementById('roll').valueAsNumber !== 0);
    await press('hangs');
    // The page fills the field with the height at which it hangs now.
    await page.waitForFunction(() => document.getElementById('height').value !== '');
    for (const [typed, height] of [['3', 3], ['1,5', 1.5]]) {
        const { height: before } = await wall(1);
        await page.locator('#height').click({ clickCount: 3 });
        await page.keyboard.type(typed);
        await page.keyboard.press('Enter');
        await page.waitForFunction((was) => !document.getElementById('totals').textContent.includes(`${was.toFixed(2)} m high`), before);
        assert.equal(await value('height'), height);
        // An item is lower than 1.5 m, so the wall says by itself how high this one hangs.
        const { height: top } = await wall(1);
        assert.ok(top > height && top < height + 1.5, `${typed} m gives a wall of ${top} m`);
    }
});
