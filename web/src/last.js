/**
 * The rig that this page has shown last. The browser keeps it, so that it is back after a reload and at the next visit.
 *
 * Each tab has its own, and a new tab begins with the one that was changed last.
 */
const NAME = 'wall';
/** A rig that is too much for a device has ended the page by then. */
const PROVEN_MS = 5000;
/** Looked up one by one, because the name alone already throws in a browser that keeps nothing. */
const ofTab = () => sessionStorage;
const ofAll = () => localStorage;
let last = null;
let isTried = false;
/** Where the rig of this page belongs. One that only came back after a reload is no newer than those of other tabs. */
let stores = [ofTab, ofAll];

/** Returns whether every one of them has it. */
function write() {
    return stores.map((store) => {
        try {
            if (last === null) {
                store().removeItem(NAME);
            } else {
                store().setItem(NAME, JSON.stringify({ ...last, isTried }));
            }

            return true;
        } catch {
            return false;
        }
    }).every(Boolean);
}

/** Keeps a rig in the place of the last one, and nothing when it is empty. Returns whether the browser did. */
export function keepLast({ rows, name, unsaved }) {
    last = rows.length === 0 ? null : { rows, name, unsaved };
    stores = [ofTab, ofAll];

    return write();
}

/** The rig to bring back, or null. With `isTried` the page has ended the last time before it was up. */
export function lastRig() {
    for (const store of [ofTab, ofAll]) {
        try {
            const rig = JSON.parse(store().getItem(NAME));
            if (rig?.rows?.length > 0) {
                last = rig;
                stores = store === ofTab ? [ofTab] : [ofTab, ofAll];

                return rig;
            }
        } catch {
            // Nothing is kept there, or nothing that can be read.
        }
    }

    return null;
}

/**
 * Notes that the last rig is about to come back. Without that, one that ends the page would do so at every visit.
 * Returns whether the browser has kept it.
 */
export function tryLast() {
    isTried = true;

    return write();
}

function prove() {
    if (isTried) {
        isTried = false;
        write();
    }
}

/** The rig is up, or it will not come. Whoever leaves before that has not been thrown out by it either. */
export const proveLast = (isUp) => setTimeout(prove, isUp ? PROVEN_MS : 0);
window.addEventListener('pagehide', prove);
