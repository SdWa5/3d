/**
 * The person for scale: pressed it walks, dragged it stands elsewhere. A game pad steers it, and the view as well.
 *
 * Whatever keys, buttons and a pad ask for comes together here, because it means something else while somebody walks.
 */
import { createControls } from './controls.js';
import { wish } from './keys.js';
import { connectPad } from './pad.js';

const $ = (id) => document.getElementById(id);
/** What the buttons of a pad ask for. The others belong to the walk, see walk.js. */
const PAD = {
    LT: ['place'], RT: ['remove'], X: ['turn'], Y: ['take'], View: ['back'],
    LB: ['next', -1], RB: ['next', 1], left: ['tip', -1], right: ['tip'], up: ['choose', -1],
};

/**
 * @param {HTMLCanvasElement} canvas
 * @param {object} room
 * @param {ReturnType<import('./hands.js').createHands>} hands
 * @param {Object<string, (value?: number) => void>} acts what can be asked for, beside what the hands do in a walk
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
    const act = (what, value) => {
        if (what === 'help') {
            controls.toggle();
        } else if (!walking || !hands.press(what, value)) {
            acts[what]?.(value);
        }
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
    document.querySelectorAll('[data-act]').forEach((button) => button.addEventListener('click', () => act(button.dataset.act)));
    // A walk keeps the keys for itself and asks the same.
    document.addEventListener('keydown', (event) => event.repeat || act(wish(event)));
    connectPad((pad) => {
        if (pad.pressed.length > 0 || [...pad.left, ...pad.right].some((value) => value !== 0)) {
            controls.uses('pad');
        }
        pad.pressed.filter((name) => name in PAD).forEach((name) => act(...PAD[name]));
        pad.pressed.includes('Menu') && walk();
        pad.tapped.includes('down') && act('help');
        pad.held.includes('down') && act('full');
        room.steer(pad);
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
