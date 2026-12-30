/** The list of controls in the corner of the room. It names those of what was used last, as games do it. */
const HELP = {
    keys: {
        walk: {
            'W A S D, arrows': 'walk', 'Hold Shift': 'run', 'Mouse, I J K L': 'look', Space: 'jump, climb', C: 'crouch, while running: slide',
            X: 'lie down', Esc: 'end', H: 'hide this',
        },
        view: {
            Drag: 'turn', 'Right drag': 'move', Wheel: 'closer, back', Click: 'select an item', 'Drag an item': 'move it',
            'Alt with it': 'free of neighbours and grid', 'Click the person': 'walk', 'Drag the person': 'move it',
            'Game pad': 'press a button on it', H: 'hide this',
        },
    },
    pad: {
        walk: {
            'Left stick': 'walk', 'Left stick ahead twice': 'run', 'Right stick': 'look', A: 'jump, climb',
            B: 'crouch, while running: slide', 'Hold B': 'lie down', 'Menu, three lines': 'end', 'Cross down': 'hide this',
        },
        view: {
            'Left stick': 'move', 'Right stick': 'turn', 'RT LT': 'closer, back', X: 'turn the selected item',
            'Cross right': 'lay it on its side', 'Menu, three lines': 'walk', 'Cross down': 'hide this',
        },
    },
    touch: {
        walk: {
            'Left thumb': 'walk, further out: run', 'Right thumb': 'look', 'Tap on the right': 'jump, climb', 'Button Walk': 'end',
        },
        view: {
            'One finger': 'turn', 'Two fingers': 'closer, back, move', 'Tap an item': 'select it', 'Drag an item': 'move it',
            'Tap the person': 'walk', 'Drag the person': 'move it',
        },
    },
};
const $ = (id) => document.getElementById(id);

/** @param {() => boolean} walks whether somebody walks */
export function createControls(walks) {
    let used = matchMedia('(pointer: fine)').matches ? 'keys' : 'touch';
    /** Whether the list is open, while walking and beside it. A phone has little room and waits for the button. */
    const wanted = { walk: used === 'keys', view: false };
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
        /** A pad just found shows what its buttons do, in a walk and beside it. */
        welcomePad() {
            Object.assign(wanted, { walk: true, view: true });
            used = 'pad';
            show();
        },
    };
}
