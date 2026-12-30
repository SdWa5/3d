/** How far a view opens in a room of any shape. */

/** Width by height of the room in which the angle of the settings goes from bottom to top. */
const SHAPE = 1.6;
/** Beyond it what is near the edge is only drawn out. */
const WIDEST_DEG = 120;

/**
 * What a narrow room loses at its sides comes above and below, and in a wide one it is the other way round. So a phone in
 * the hand sees more than the slice a fixed angle would leave of the room.
 *
 * @param {number} degrees as the settings have it
 * @param {number} aspect width by height of the room
 * @returns {number} the degrees from bottom to top
 */
export const opened = (degrees, aspect) => Math.min(
    WIDEST_DEG,
    Math.atan(Math.tan(degrees * Math.PI / 360) * Math.sqrt(SHAPE / aspect)) * 360 / Math.PI,
);
