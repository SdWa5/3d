/** Hands the built page to the browser of a test, with the header the server sends. */
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';

export const SITE = join(import.meta.dirname, '../../build/site/public');
/** As in the Caddyfile of SdWa5/vps, so a page that needs more fails here and not first on the server. */
const POLICY = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' blob:; connect-src 'self' blob:; "
    + "worker-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm' };

/** Serve test responses in Chromium without opening a listening socket. */
export const ORIGIN = 'https://builder.invalid';
export async function respond(route) {
    const url = new URL(route.request().url());
    const name = decodeURIComponent(url.pathname.slice(1)) || 'index.html';
    const path = resolve(SITE, name);
    const body = url.origin === ORIGIN && path.startsWith(SITE + sep)
        ? await readFile(path).catch(() => null)
        : null;
    await route.fulfill({
        status: body ? 200 : 404,
        headers: { 'Content-Type': TYPES[extname(name)] ?? 'application/octet-stream', 'Content-Security-Policy': POLICY },
        body: body ?? '',
    });
}

/** The page alone, whose question for the lobby finds nobody. */
export async function serve(context) {
    await context.route('**/*', respond);
    await context.routeWebSocket(/\/live\?/, (socket) => socket.close());
}
