/** How the view looks: the style it is drawn in, and a picture of it as a file. */
import { keep, kept } from './kept.js';
import { NAMES } from './styles.js';

const KEPT = 'looks';
const $ = (id) => document.getElementById(id);

/** Offers something as a file. Its address is good until the page is left, because a phone asks somebody before it loads the file. */
export function give(content, name) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(content);
    link.download = name;
    link.click();
}

/** @param {{say: (text: string) => void, mention: (text: string) => void}} page says something for good, or for a while */
export function connectLooks(room, { say, mention }) {
    let worn = NAMES[0];
    const wear = (name) => {
        worn = name;
        room.wear(name);
        $('style').textContent = name;
    };
    const { style } = kept(KEPT);
    wear(NAMES.includes(style) ? style : worn);

    return {
        /** The style after this one. The browser keeps it for the next visit. */
        next() {
            wear(NAMES[(NAMES.indexOf(worn) + 1) % NAMES.length]);
            keep(KEPT, { style: worn });
        },
        /** Saves what the view shows, named like the wall. */
        async save() {
            const name = `${$('name').value.replace(/[\\/:*?"<>|\s]+/g, ' ').trim() || 'wall'}.png`;
            try {
                give(await room.picture(), name);
                mention(`Picture saved as ${name}`);
            } catch (error) {
                say(error.message);
            }
        },
    };
}
