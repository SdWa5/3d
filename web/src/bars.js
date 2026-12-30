/**
 * The side bars. An edge is dragged or moved with the arrow keys, a button hides a bar, sections fold, and the browser
 * keeps all of it. Where the window is higher than wide, the bars lie below the room and their upper edge is dragged.
 *
 * In full screen everything goes but the room, the page's own menus as well as those of the browser.
 */
import { keep, kept } from './kept.js';

const KEPT = 'bars';
const STEP_PX = 24;
/** The list of controls lies in the room and looks after itself. */
const SECTIONS = '#left details, #right details';
const upright = matchMedia('(max-aspect-ratio: 1/1)');
/** Room for one bar at a time only. */
const narrow = matchMedia('(max-width: 60rem), (max-aspect-ratio: 1/1)');
const $ = (id) => document.getElementById(id);
/** Below the room a bar has two sizes, because whoever walks needs more of the room. */
const state = { left: null, right: null, below: null, walk: null, hidden: [], folded: [] };
/** The bars that were hidden before full screen, null beside it. */
let before = null;
/** Hears when full screen begins and ends. */
let changed = () => {};

function apply() {
    for (const name of ['left', 'right', 'below', 'walk']) {
        document.querySelector('main').style.setProperty(`--${name}`, state[name] === null ? null : `${state[name]}px`);
    }
    for (const name of ['left', 'right']) {
        const hidden = state.hidden.includes(name);
        $(name).hidden = hidden;
        const edge = document.querySelector(`.edge[aria-controls=${name}]`);
        edge.hidden = hidden;
        // How many percent of the window the bar takes, for whoever hears the page.
        const share = upright.matches ? $(name).offsetHeight / innerHeight : $(name).offsetWidth / innerWidth;
        edge.setAttribute('aria-valuenow', String(Math.round(share * 100)));
        edge.setAttribute('aria-orientation', upright.matches ? 'horizontal' : 'vertical');
        document.querySelector(`button[aria-controls=${name}]`).setAttribute('aria-expanded', String(!hidden));
    }
    document.body.classList.toggle('full', before !== null);
    $('full').setAttribute('aria-pressed', String(before !== null));
}

function change(values) {
    Object.assign(state, values);
    apply();
    keep(KEPT, { ...state, hidden: before ?? state.hidden });
}

function show(name) {
    change({ hidden: narrow.matches ? [name === 'left' ? 'right' : 'left'] : state.hidden.filter((other) => other !== name) });
}

/** Shows or hides a bar, by itself the other way round than it is. */
export function toggleBar(name, shown = state.hidden.includes(name)) {
    shown ? show(name) : change({ hidden: [...state.hidden, name] });
    // Its top holds what is asked for most, such as the totals and the checks.
    $(name).scrollTop = 0;
}

/** Everything but the room goes at once, and comes back as it was. */
export async function fullScreen(wanted = before === null) {
    if (wanted === (before !== null)) {
        return;
    }
    [state.hidden, before] = wanted ? [['left', 'right'], state.hidden] : [before, null];
    fit();
    changed(wanted);
    try {
        await (wanted ? document.documentElement.requestFullscreen() : document.fullscreenElement && document.exitFullscreen());
    } catch {
        // The menus of the browser stay. An iPhone never lets a page hide them, and the others only shortly after a key or a
        // press, which the button of a game pad is not.
    }
}

/** A window that got narrow keeps one bar. */
function fit() {
    narrow.matches && state.hidden.length === 0 ? show('left') : apply();
}

function connectEdge(edge) {
    const name = edge.getAttribute('aria-controls');
    const sized = () => (!upright.matches ? name : $('hand').hidden ? 'below' : 'walk');
    const resize = (pixels) => change({ [sized()]: pixels && Math.round(pixels) });
    const size = () => $(name)[upright.matches ? 'offsetHeight' : 'offsetWidth'];
    /** How far the pointer is from the outer side of the bar. */
    const reach = ({ clientX, clientY }) => {
        const { left, right, bottom } = $(name).getBoundingClientRect();

        return upright.matches ? bottom - clientY : name === 'left' ? clientX - left : right - clientX;
    };
    let between = 0;
    edge.addEventListener('pointerdown', (event) => {
        edge.setPointerCapture(event.pointerId);
        // What lies between the pointer and the bar stays between them, so the bar does not jump.
        between = reach(event) - size();
    });
    // Safari would drag the device that comes to lie under the press while the bar grows, and never tell of the release.
    edge.addEventListener('mousedown', (event) => event.preventDefault());
    edge.addEventListener('pointermove', (event) => {
        if (edge.hasPointerCapture(event.pointerId)) {
            resize(reach(event) - between);
        }
    });
    edge.addEventListener('dblclick', () => resize(null));
    edge.addEventListener('keydown', ({ key }) => {
        const [grows, shrinks] = upright.matches
            ? ['ArrowUp', 'ArrowDown']
            : name === 'left' ? ['ArrowRight', 'ArrowLeft'] : ['ArrowLeft', 'ArrowRight'];
        if (key === grows || key === shrinks) {
            resize(size() + (key === grows ? STEP_PX : -STEP_PX));
        }
    });
}

/** @param {(isFull: boolean) => void} hear hears when full screen begins and ends */
export function connectBars(hear) {
    changed = hear;
    Object.assign(state, kept(KEPT));
    document.querySelectorAll('.edge').forEach(connectEdge);
    for (const button of document.querySelectorAll('nav [aria-controls]')) {
        button.addEventListener('click', () => toggleBar(button.getAttribute('aria-controls')));
    }
    document.addEventListener('keydown', ({ key }) => key === 'Escape' && fullScreen(false));
    // Where the browser takes Escape for itself, it tells only that its full screen is over. One that began too late ends here.
    document.addEventListener('fullscreenchange', () => {
        if (!document.fullscreenElement) {
            fullScreen(false);
        } else if (before === null) {
            document.exitFullscreen();
        }
    });
    for (const section of document.querySelectorAll(SECTIONS)) {
        section.open = !state.folded.includes(section.id);
        section.addEventListener('toggle', () => change({ folded: [...document.querySelectorAll(SECTIONS)].filter(({ open }) => !open).map(({ id }) => id) }));
    }
    narrow.addEventListener('change', fit);
    window.addEventListener('resize', apply);
    fit();
}

/** Brings the fields of the selected item into sight, unless the room is wanted alone. */
export function showFields() {
    if (narrow.matches && state.hidden.length < 2) {
        show('right');
    }
    $('of-selected').scrollIntoView({ block: narrow.matches ? 'start' : 'nearest' });
}
