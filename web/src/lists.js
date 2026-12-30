/** What the lists in the side bars are made of. */
import { front } from './front.js';

/** The tooltip of a rig in a list. */
export const OPENS = 'Opens this rig in place of the one here';

/** Whether a text has every word of a search, in any order. */
export const has = (text, search) => search.toLowerCase().split(/\s+/).every((word) => text.toLowerCase().includes(word));

export function items(list, entries) {
    list.replaceChildren(...entries.map((entry) => {
        const item = document.createElement('li');
        item.append(...[entry].flat());

        return item;
    }));
}

export function button(text, press, title) {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = text;
    element.title = title;
    element.addEventListener('click', press);

    return element;
}

/** A rig to pick, with its front view above its name and size. The view follows when the rig is still on its way. */
export function card({ name, totals }, answer, press, deviceOf) {
    const entry = button(name, press, OPENS);
    const view = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    entry.prepend(view);
    entry.append(' ', Object.assign(document.createElement('small'), {
        textContent: `${totals.width_m.toFixed(1)} × ${totals.height_m.toFixed(1)} m`,
    }));
    Promise.resolve(answer).then((ready) => {
        if (ready) {
            view.outerHTML = front(ready.cabinets, deviceOf);
        }
    });

    return entry;
}
