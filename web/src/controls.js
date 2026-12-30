/** The list of controls in the corner of the room. It names those of what was used last, as games do it. */
const HELP = {
    keys: {
        walk: {
            'W A S D, arrows': 'walk', 'Hold Shift': 'run', 'Mouse, I J K L': 'look', Space: 'jump, climb', C: 'crouch, while running: slide',
            X: 'lie down', 'Wheel, 1 to 9': 'choose a device', 'Key 0': 'empty hand', 'Right click': 'place, empty hand: select',
            'Left click': 'remove', R: 'turn', F: 'tip over to the right', 'Wheel, selected': 'lift what hangs', Q: 'take what you look at', E: 'list of devices', Z: 'undo', V: 'next style',
            P: 'save a picture', B: 'full screen', Esc: 'end', H: 'hide this',
        },
        view: {
            Drag: 'turn', 'Right drag': 'move', Wheel: 'closer, back', Click: 'select an item', 'Drag an item': 'move it',
            'Alt with it': 'free of neighbours and grid', 'Click the person': 'walk', 'Drag the person': 'move it',
            R: 'turn the selected item', F: 'tip it over to the right', Z: 'undo', V: 'next style', P: 'save a picture',
            'T N': 'side bars', B: 'full screen', 'Game pad': 'press a button on it', H: 'hide this',
        },
    },
    pad: {
        walk: {
            'Left stick': 'walk', 'Left stick ahead twice': 'run', 'Right stick': 'look', A: 'jump, climb',
            B: 'crouch, while running: slide', 'Hold B': 'lie down', 'LB RB': 'choose a device', 'Cross up': 'empty hand',
            LT: 'place, empty hand: select', RT: 'remove', X: 'turn', 'Cross left, right': 'tip over to there',
            'LB RB, selected': 'lift what hangs', Y: 'take what you look at',
            'View, two squares': 'undo', 'Menu, three lines': 'end', 'Cross down': 'hide this, hold: full screen',
        },
        view: {
            'Left stick': 'move', 'Right stick': 'turn', 'RT LT': 'closer, back', X: 'turn the selected item',
            'Cross left, right': 'tip it over to there', 'View, two squares': 'undo', 'Menu, three lines': 'walk',
            'Cross down': 'hide this, hold: full screen',
        },
    },
    touch: {
        walk: {
            'Left thumb': 'walk, further out: run', 'Right thumb': 'look', 'Tap on the right': 'jump, climb',
            'Slots below': 'choose a device, 0: none', 'Button Walk': 'end',
        },
        view: {
            'One finger': 'turn', 'Two fingers': 'closer, back, move', 'Tap an item': 'select it', 'Drag an item': 'move it',
            'Tap the person': 'walk', 'Drag the person': 'move it',
        },
    },
};
/** How the menus come back from full screen. Fingers have the button for it. */
const BACK = { keys: 'B or Esc brings the menus back', pad: 'Hold the cross down again to get the menus back' };
const $ = (id) => document.getElementById(id);

/** @param {() => boolean} walks whether somebody walks */
export function createControls(walks) {
    let used = matchMedia('(pointer: fine)').matches ? 'keys' : 'touch';
    /** Whether the list is open, while walking and beside it. A phone has little room and waits for the button. */
    let wanted = { walk: used === 'keys', view: false };
    /** How that was before full screen, which has no list until somebody asks for it. */
    let usual = null;
    const mode = () => (walks() ? 'walk' : 'view');

    const show = () => {
        $('controls').open = wanted[mode()];
        $('help').replaceChildren(...Object.entries(HELP[used][mode()]).flatMap(([button, does]) => [
            Object.assign(document.createElement('dt'), { textContent: button }),
            Object.assign(document.createElement('dd'), { textContent: does }),
        ]));
    };
    const toggle = () => {
        wanted[mode()] = !wanted[mode()];
        show();
    };
    const uses = (what) => {
        if (what !== used) {
            used = what;
            show();
        }
    };
    // Before everybody else, because a walk keeps the keys for itself.
    window.addEventListener('keydown', () => uses('keys'), { capture: true });
    window.addEventListener('pointerdown', ({ pointerType }) => uses(pointerType === 'touch' ? 'touch' : 'keys'), { capture: true });
    $('controls').firstElementChild.addEventListener('click', (event) => {
        event.preventDefault();
        toggle();
    });
    show();

    return {
        show,
        toggle,
        uses,
        /** Full screen begins or ends. Returns what to say about the way back, if anything. */
        full(isFull) {
            [wanted, usual] = isFull ? [{ walk: false, view: false }, wanted] : [usual, null];
            show();

            return isFull ? BACK[used] : undefined;
        },
        /** A pad just found shows what its buttons do, in a walk and beside it. */
        welcomePad() {
            Object.assign(wanted, { walk: true, view: true });
            used = 'pad';
            show();
        },
    };
}
