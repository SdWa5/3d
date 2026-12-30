/** The person for scale: pressed it walks, dragged it stands elsewhere. A game pad steers it, and the view as well. */
import { createControls } from './controls.js';
import { connectPad } from './pad.js';

const $ = (id) => document.getElementById(id);
const press = (id) => $(id).click();

/**
 * @param {HTMLCanvasElement} canvas
 * @param {object} room
 * @param {{pointer: (event: PointerEvent) => number[], pressPx: number, begin: () => void, mention: (text: string, milliseconds?: number) => void}} page
 *     where a pointer is in the room, below how many pixels a press is no drag, what comes before a walk, and how
 *     something is said that goes away again
 */
export function connectPerson(canvas, room, { pointer, pressPx, begin, mention }) {
    let walking = false;
    /** Under a pressed pointer: where the person is held, where the press began and whether it moves. */
    let held = null;
    const controls = createControls(() => walking);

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
            $('low').hidden = !walks;
            controls.show();
        };
        turn(true);
        if (!matchMedia('(pointer: fine)').matches && !$('controls').open) {
            mention('Left thumb walks, further out it runs. Right thumb looks, a tap there jumps and climbs', 8000);
        }
        room.walk(() => turn(false), controls.toggle);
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
    $('low').addEventListener('click', () => room.duck('crouch'));
    document.addEventListener('keydown', ({ code, target, repeat, ctrlKey, altKey, metaKey }) => {
        if (code === 'KeyH' && !repeat && !ctrlKey && !altKey && !metaKey && !target.matches('input, select')) {
            controls.toggle();
        }
    });
    connectPad((pad) => {
        if (pad.pressed.length > 0 || [...pad.left, ...pad.right].some((value) => value !== 0)) {
            controls.uses('pad');
        }
        if (!walking) {
            // Without a selected item both buttons are off.
            pad.pressed.includes('X') && press('turn');
            pad.pressed.includes('right') && press('lay');
        }
        pad.pressed.includes('Menu') && walk();
        pad.pressed.includes('down') && controls.toggle();
        room.steer(pad);
    }, (isKnown) => {
        controls.welcomePad();
        mention(isKnown ? 'Game pad found' : 'Game pad found, but this browser does not know its buttons. Some may be elsewhere');
    });

    return {
        get isWalking() {
            return walking;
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
