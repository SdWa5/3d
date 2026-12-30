/** How an item lies. The project rolls it first, then tilts it, then turns it, each about the middle of its foot. */
import * as THREE from 'three';

const { degToRad, radToDeg } = THREE.MathUtils;
/** Rounds, so that a quarter gives the numbers themselves. */
const clean = (value, digits) => Number(value.toFixed(digits)) + 0;
const matrix = ({ yaw, pitch, roll }) => new THREE.Matrix4()
    .makeRotationFromEuler(new THREE.Euler(degToRad(pitch), degToRad(roll), degToRad(yaw), 'ZXY'));

/** Where a point of an item comes to, seen from the middle of its foot. */
export const turned = (way, point) => new THREE.Vector3(...point).applyMatrix4(matrix(way)).toArray().map((value) => clean(value, 9));

/** How an item lies, and how a row says that. */
export const wayOf = (row) => ({ yaw: row.yaw_deg ?? 0, pitch: row.pitch_deg ?? 0, roll: row.roll_deg ?? 0 });
export const lying = ({ yaw, pitch, roll }) => ({ yaw_deg: yaw, pitch_deg: pitch, roll_deg: roll });

/** How wide, deep and high the box around an item is that lies this way. */
export function around(way, [width, depth, height]) {
    const corner = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, y]) => turned(way, [x * width, y * depth, height]).map(Math.abs));

    return [0, 1, 2].map((axis) => Math.max(...corner.map((far) => far[axis])));
}

/**
 * Tips an item over by a quarter, its top towards a direction in the plan. It goes about the one of its own axes that is closest
 * to that, so an item that stands askew lies flat afterwards.
 */
export function tipped(way, [x, y]) {
    const before = matrix(way);
    const about = new THREE.Vector3(-y, x, 0);
    const [axis] = [0, 1, 2]
        .map((column) => new THREE.Vector3().setFromMatrixColumn(before, column))
        .flatMap((own) => [own, own.clone().negate()])
        .sort((one, other) => other.dot(about) - one.dot(about));
    const after = new THREE.Matrix4().makeRotationAxis(axis, Math.PI / 2).multiply(before);
    const angles = new THREE.Euler().setFromRotationMatrix(after, 'ZXY');
    const [pitch, roll, yaw] = [angles.x, angles.y, angles.z].map((angle) => clean(radToDeg(angle), 4));

    return { yaw: (yaw + 360) % 360, pitch, roll: (roll + 360) % 360 };
}
