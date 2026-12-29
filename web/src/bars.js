/**
 * The side bars. An edge is dragged or moved with the arrow keys, a button hides a bar, sections fold, and the browser
 * keeps all of it. Where the window is higher than wide, the bars lie below the room and their upper edge is dragged.
 */
const KEPT = 'bars';
const STEP_PX = 24;
const upright = matchMedia('(max-aspect-ratio: 1/1)');
/** Room for one bar at a time only. */
const narrow = matchMedia('(max-width: 60rem), (max-aspect-ratio: 1/1)');
const $ = (id) => document.getElementById(id);
const state = { left: null, right: null, below: null, hidden: [], before: [], folded: [] };

function apply() {
    for (const name of ['left', 'right', 'below']) {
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
    $('alone').setAttribute('aria-pressed', String(state.hidden.length === 2));
}

function change(values) {
    Object.assign(state, values);
    apply();
    try {
        localStorage.setItem(KEPT, JSON.stringify(state));
    } catch {
        // A browser can refuse to keep anything. Then every visit starts as the first.
    }
}

function show(name) {
    change({ hidden: narrow.matches ? [name === 'left' ? 'right' : 'left'] : state.hidden.filter((other) => other !== name) });
}

/** A window that got narrow keeps one bar. */
function fit() {
    narrow.matches && state.hidden.length === 0 ? show('left') : apply();
}

function connectEdge(edge) {
    const name = edge.getAttribute('aria-controls');
    const resize = (pixels) => change({ [upright.matches ? 'below' : name]: pixels && Math.round(pixels) });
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

export function connectBars() {
    try {
        Object.assign(state, JSON.parse(localStorage.getItem(KEPT)));
    } catch {
        // As above.
    }
    document.querySelectorAll('.edge').forEach(connectEdge);
    for (const button of document.querySelectorAll('nav [aria-controls]')) {
        const name = button.getAttribute('aria-controls');
        button.addEventListener('click', () => {
            state.hidden.includes(name) ? show(name) : change({ hidden: [...state.hidden, name] });
            // Its top holds what is asked for most, such as the totals and the checks.
            $(name).scrollTop = 0;
        });
    }
    // Both bars go at once, and come back as they were.
    $('alone').addEventListener('click', () => {
        change(state.hidden.length === 2 ? { hidden: state.before } : { hidden: ['left', 'right'], before: state.hidden });
        fit();
    });
    for (const section of document.querySelectorAll('details')) {
        section.open = !state.folded.includes(section.id);
        section.addEventListener('toggle', () => change({ folded: [...document.querySelectorAll('details:not([open])')].map(({ id }) => id) }));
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
