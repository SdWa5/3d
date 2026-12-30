/**
 * The person for scale: pressed it walks, dragged it stands elsewhere. A game pad steers it, and the view as well.
 *
 * Whatever keys, buttons and a pad ask for comes together here, because it means something else while somebody walks.
 */
import { createControls } from './controls.js';
import { ask, LASTING, wish } from './keys.js';
import { connectPad } from './pad.js';

const $ = (id) => document.getElementById(id);
/** What the buttons of a pad ask for, always, only in a walk and only beside it. The others belong to the walk, see walk.js. */
const PAD = { X: ['turn'], View: ['back'], LB: ['next', -1], RB: ['next', 1], left: ['tip', -1], right: ['tip'] };
const WALK = { ...PAD, LT: ['place'], RT: ['remove'], up: ['choose', -1] };
const VIEW = { ...PAD, A: ['grab'], B: ['remove'] };
/** How long a button on the page is down until it counts as held, and how often one that lasts asks from then on. */
const [HELD_MS, AGAIN_MS] = [350, 40];

/** A button asks when it is pressed. Held, the lasting ones go on instead, and "Crouch" asks for more than that. */
function connectButton(button, act) {
    const what = button.dataset.act;
    const lasts = LASTING.includes(what);
    let timer = 0;
    let isHeld = false;
    const ask = () => {
        // The first one of those that go on is a press like any other.
        act(what, isHeld || !lasts);
        isHeld = true;
        // It is gone from under the finger when somebody else has removed the item.
        timer = lasts && !button.matches(':disabled') ? setTimeout(ask, AGAIN_MS) : 0;
    };

    button.addEventListener('click', () => isHeld || act(what));
    button.addEventListener('pointerdown', () => { isHeld = false; });
    // A key presses it without a pointer.
    button.addEventListener('keydown', () => { isHeld = false; });
    if (lasts || what === 'low') {
        button.addEventListener('pointerdown', () => { timer = setTimeout(ask, HELD_MS); });
        ['pointerup', 'pointercancel', 'pointerleave'].forEach((name) => button.addEventListener(name, () => clearTimeout(timer)));
        // Else a phone offers to do something with what is held.
        button.addEventListener('contextmenu', (event) => event.preventDefault());
    }
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {object} room
 * @param {ReturnType<import('./hands.js').createHands>} hands
 * @param {Object<string, (value?: *, isHeld?: boolean) => *>} acts what can be asked for, beside what the hands do in a walk
 * @param {{pointer: (event: PointerEvent) => number[], pressPx: number, begin: () => void, step: (at: ?Array) => void, mention: (text: string, milliseconds?: number) => void}} page
 *     where a pointer is in the room, below how many pixels a press is no drag, what comes before a walk, what hears
 *     where one is in it and null at its end, and how something is said that goes away again
 */
export function connectPerson(canvas, room, hands, acts, { pointer, pressPx, begin, step, mention }) {
    let walking = false;
    /** Under a pressed pointer: where the person is held, where the press began and whether it moves. */
    let held = null;
    const controls = createControls(() => walking);

    /** Does what is asked for: with the hands of who walks, else to the selected item or the page. */
    const act = (what, value, isHeld) => {
        if (what === 'help') {
            controls.toggle();
        } else if (!walking || !hands.press(what, value, isHeld)) {
            return acts[what]?.(value, isHeld);
        }

        return undefined;
    };

    const walk = () => {
        if (walking) {
            room.rest();

            return;
        }
        walking = true;
        begin();
        const turn = (walks) => {
            walking = walks;
            $('walk').setAttribute('aria-pressed', String(walks));
            $('hand').hidden = !walks;
            controls.show();
        };
        turn(true);
        if (!matchMedia('(pointer: fine)').matches && !$('controls').open) {
            mention('Left thumb walks, further out it runs. Right thumb looks, a tap there jumps and climbs', 8000);
        }
        room.walk(() => {
            turn(false);
            hands.stop();
            step(null);
        }, () => {
            hands.look();
            step(room.whereabouts());
        }, act);
    };
    /** Tells who points at the person what a press does. */
    const show = (pointed) => {
        canvas.style.cursor = pointed ? 'pointer' : '';
        canvas.title = pointed ? 'Click to walk, drag to move' : '';
    };

    canvas.addEventListener('pointermove', (event) => {
        if (held?.pointerId === event.pointerId) {
            held.moving ||= Math.hypot(event.clientX - held.x, event.clientY - held.y) >= pressPx;
            if (held.moving) {
                held.at = room.carry(...pointer(event), held.at);
            }
        } else if (!walking && event.buttons === 0) {
            show(event.pointerType === 'mouse' && room.meets(...pointer(event)) !== null);
        }
    });
    // Moved, the person stands somewhere else. Only pressed, one sees with its eyes.
    canvas.addEventListener('pointerup', (event) => {
        if (held?.pointerId === event.pointerId && !held.moving) {
            show(false);
            walk();
        }
    });
    canvas.addEventListener('lostpointercapture', (event) => {
        if (held?.pointerId === event.pointerId) {
            held = null;
            room.hold(false);
        }
    });
    $('walk').addEventListener('click', walk);
    document.querySelectorAll('[data-act]').forEach((button) => connectButton(button, act));
    // A walk keeps the keys for itself and asks the same.
    document.addEventListener('keydown', (event) => {
        // A key that has moved an item does not move a side bar as well.
        if (ask(event, wish(event), act)) {
            event.preventDefault();
        }
    });
    connectPad((pad) => {
        const isMoving = [...pad.left, ...pad.right, ...pad.pulled].some((value) => value !== 0);
        if (pad.pressed.length > 0 || isMoving) {
            controls.uses('pad');
        }
        const buttons = walking ? WALK : VIEW;
        pad.pressed.filter((name) => name in buttons).forEach((name) => act(...buttons[name]));
        pad.lasting.filter((name) => buttons[name]?.[0] === 'next').forEach((name) => act(...buttons[name], true));
        pad.pressed.includes('Menu') && walk();
        pad.tapped.includes('Y') && act('take');
        pad.held.includes('Y') && act('move');
        pad.held.includes('up') && act('hang');
        pad.tapped.includes('down') && act('help');
        pad.held.includes('down') && act('full');
        room.steer(pad);
        // Beside a walk an item goes along with the middle of the view, as long as A is held.
        isMoving && act('drag');
        pad.released.includes('A') && act('drop');
    }, (isKnown) => {
        controls.welcomePad();
        mention(isKnown ? 'Game pad found' : 'Game pad found, but this browser does not know its buttons. Some may be elsewhere');
    });

    return {
        get isWalking() {
            return walking;
        },
        /** Full screen begins or ends. */
        full(isFull) {
            const back = controls.full(isFull);
            back && mention(back);
        },
        /** Takes a press that meets the person, before anything else can have it. Returns whether it did. */
        take(event) {
            const at = event.isPrimary && event.button === 0 ? room.meets(...pointer(event)) : null;
            if (at === null) {
                return false;
            }
            if (event.pointerType === 'touch') {
                // Else a tap comes a second time, as a mouse.
                event.preventDefault();
            }
            room.hold(true);
            canvas.setPointerCapture(event.pointerId);
            held = { pointerId: event.pointerId, at, x: event.clientX, y: event.clientY, moving: false };

            return true;
        },
    };
}
