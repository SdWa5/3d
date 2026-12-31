/** The rig that the browser keeps between two visits of the built page. Needs `npm run build` before it. */
import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { chromium } from 'playwright-core';
import { ORIGIN, serve } from './site.mjs';

const FLEXY = 'Flexy Folded Horn Hybrid';
const complaints = [];
let browser;
let context;
let page;

/** One more tab of the same browser. */
async function tab() {
    const fresh = await context.newPage();
    fresh.on('console', (message) => message.type() === 'error' && complaints.push(message.text()));
    fresh.on('pageerror', (error) => complaints.push(String(error)));
    fresh.setDefaultTimeout(30_000);
    await fresh.goto(ORIGIN + '/');
    await isReady(fresh);

    return fresh;
}

before(async () => {
    browser = await chromium.launch({ executablePath: process.env.CHROME });
});

beforeEach(async () => {
    context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await serve(context);
    page = await tab();
});

afterEach(() => context.close());

after(async () => {
    await browser?.close();
    assert.deepEqual(complaints, []);
});

const isReady = (on) => on.locator('#devices button').first().waitFor();
const add = (on = page) => on.locator('#devices button', { hasText: FLEXY }).click();
/** Waits until the rig has so many items. */
const has = (items, on = page) => on.locator('#totals', { hasText: items === 0 ? /^(Empty|0 items)/ : new RegExp(`^${items} items?,`) }).waitFor();
/** Waits until PHP has nothing to do any more. */
const settled = () => page.waitForFunction(() => Number(document.getElementById('room').dataset.open ?? 0) === 0);
const asks = () => page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
/** Changes what the browser keeps, for this tab and for the next visit. */
const change = (values) => page.evaluate((changed) => [sessionStorage, localStorage]
    .forEach((store) => store.setItem('wall', JSON.stringify({ ...JSON.parse(store.getItem('wall')), ...changed }))), values);
async function reload() {
    await page.reload();
    await isReady(page);
}

test('the rig is back after a reload, with its name and whether it is saved as a file', async () => {
    await add();
    await page.locator('#copy').click();
    await has(2);
    await page.locator('#cabinet').selectOption('p1');
    await page.locator('#remove').click();
    await has(1);
    await page.locator('#of-file').click();
    await page.locator('#name').fill('Mine');
    await page.keyboard.press('Escape');
    assert.equal(await asks(), false, 'the browser has it, so nothing would be lost');
    await reload();
    await has(1);
    assert.equal(await page.locator('#name').inputValue(), 'Mine');
    // The number of what comes next is none that is there.
    await add();
    await has(2);

    const questions = [];
    page.on('dialog', (dialog) => {
        questions.push(dialog.message());
        dialog.dismiss();
    });
    const openOther = () => page.locator('#file').setInputFiles({
        name: 'other.yaml',
        mimeType: 'application/yaml',
        buffer: Buffer.from('id: other\nname: Other\nplacements:\n  - {device: flexy-folded-horn-hybrid, at: [0, 0]}\n'),
    });
    await reload();
    await has(2);
    await openOther();
    assert.deepEqual(questions, ['Discard this rig?']);
    await page.locator('#of-file').click();
    await page.locator('#save').click();
    await page.locator('#status', { hasText: 'built once more' }).waitFor();
    await reload();
    await has(2);
    await openOther();
    await has(1);
    assert.equal(questions.length, 1);
});

test('a press while the rig comes back waits for it', async () => {
    await add();
    await has(1);
    const held = Promise.withResolvers();
    await page.route('**/php/php.wasm', async (route) => {
        await held.promise;
        await route.fallback();
    });
    await reload();
    await add();
    assert.equal(await page.locator('#totals').textContent(), 'Empty');
    held.resolve();
    await has(2);
});

test('each tab keeps its own rig, and a new one begins with what was changed last', async () => {
    await add();
    await has(1);
    const other = await tab();
    await has(1, other);
    await add(other);
    await has(2, other);

    await reload();
    await has(1);
    await other.reload();
    await has(2, other);
    await has(2, await tab());
});

test('an emptied rig does not come back', async () => {
    await add();
    await has(1);
    await page.locator('#remove').click();
    await has(0);
    await settled();
    await reload();
    await settled();
    await has(0);
    assert.equal(await page.evaluate(() => sessionStorage.length + (localStorage.getItem('wall') ?? '').length), 0);
});

test('a rig that cannot be built any more stays away with a word, and building goes on', async () => {
    await add();
    await has(1);
    await change({ rows: [{ id: 'p1', device: 'a-device-that-is-gone', at: [0, 0] }], name: 'Gone' });
    await reload();
    await page.locator('#status', { hasText: /^Your last rig is not back: .*a-device-that-is-gone/ }).waitFor();
    assert.equal(await page.locator('#name').inputValue(), '');
    assert.equal(await asks(), false);
    await add();
    await has(1);
});

test('a rig that has ended the page is only tried again when somebody says so', async () => {
    const answers = ['dismiss', 'accept'];
    page.on('dialog', (dialog) => dialog[answers.shift()]());
    await add();
    await has(1);
    await change({ isTried: true });
    await reload();
    await settled();
    await has(0);
    await reload();
    await settled();
    await has(0);
    assert.equal(answers.length, 1, 'it was forgotten, so nothing is asked');

    await add();
    await has(1);
    await change({ isTried: true });
    await reload();
    await has(1);
    // Leaving the page by oneself is no sign of trouble.
    await reload();
    await has(1);
    assert.equal(answers.length, 0);
});

test('leaving asks where the browser keeps nothing', async () => {
    await page.addInitScript(() => {
        Storage.prototype.setItem = () => { throw new Error('full'); };
    });
    await reload();
    await add();
    await has(1);
    assert.equal(await asks(), true);
    await page.locator('#of-file').click();
    await page.locator('#save').click();
    await page.locator('#status', { hasText: 'built once more' }).waitFor();
    assert.equal(await asks(), false);
});
