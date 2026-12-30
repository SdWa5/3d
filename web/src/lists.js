/** What the lists in the side bars are made of. */
import { front } from './front.js';

/** Whether a text has every word of a search, in any order. */
export const has = (text, search) => search.toLowerCase().split(/\s+/).every((word) => text.toLowerCase().includes(word));

export function items(list, entries) {
    list.replaceChildren(...entries.map((entry) => {
        const item = document.createElement('li');
        item.append(...[entry].flat());

        return item;
    }));
}

export function button(text, press) {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = text;
    element.addEventListener('click', press);

    return element;
}

/** A wall to pick, with its front view above its name and size. The view follows when the wall is still on its way. */
export function card({ name, totals }, answer, press, deviceOf) {
    const entry = button(name, press);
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
