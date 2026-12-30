/** The settings of the view. The form in the page holds what a first visit starts with, and the browser keeps changes. */
import { keep, kept } from './kept.js';

const KEPT = 'settings';
const form = document.getElementById('settings');

/**
 * @returns {{fov: number, fast: boolean, walk: number, speed: number, turned: boolean}} the field of view in degrees, whether
 *     speed counts more than looks, and for the walk its own field of view, how fast one looks around and whether up looks down
 */
function chosen() {
    const { fov, graphics, walk, speed, looking } = Object.fromEntries(new FormData(form));
    form.elements.degrees.value = `${fov}°`;
    form.elements.wide.value = `${walk}°`;
    form.elements.times.value = `${speed} ×`;

    return { fov: Number(fov), fast: graphics === 'fast', walk: Number(walk), speed: Number(speed), turned: looking === 'turned' };
}

/** Takes what an earlier visit has chosen. */
export function settings() {
    const values = kept(KEPT);
    for (const field of form.querySelectorAll('[name]:not(output)')) {
        field.value = values[field.name] ?? field.value;
    }

    return chosen();
}

/** @param {(settings: ReturnType<typeof chosen>) => void} apply hears every change */
export function connectSettings(apply) {
    const change = () => {
        apply(chosen());
        keep(KEPT, Object.fromEntries(new FormData(form)));
    };
    form.addEventListener('input', change);
    // The fields get their first values back only after this event.
    form.addEventListener('reset', () => setTimeout(change));
}
