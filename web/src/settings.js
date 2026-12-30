/** The settings of the view. The form in the page holds what a first visit starts with, and the browser keeps changes. */
import { keep, kept } from './kept.js';

const KEPT = 'settings';
const form = document.getElementById('settings');

/** @returns {{fov: number, fast: boolean}} the field of view in degrees, and whether speed counts more than looks */
function chosen() {
    const { fov, graphics } = Object.fromEntries(new FormData(form));
    form.elements.degrees.value = `${fov}°`;

    return { fov: Number(fov), fast: graphics === 'fast' };
}

/** Takes what an earlier visit has chosen. */
export function settings() {
    const values = kept(KEPT);
    for (const field of form.querySelectorAll('[name]:not(output)')) {
        field.value = values[field.name] ?? field.value;
    }

    return chosen();
}

/** @param {(settings: {fov: number, fast: boolean}) => void} apply hears every change */
export function connectSettings(apply) {
    const change = () => {
        apply(chosen());
        keep(KEPT, Object.fromEntries(new FormData(form)));
    };
    form.addEventListener('input', change);
    // The fields get their first values back only after this event.
    form.addEventListener('reset', () => setTimeout(change));
}
