/**
 * The styles the room is drawn in: the default to work with, pretty to show, in lines like a drawing, and as a comic.
 *
 * Pretty is a studio: the wall is lit from the front and from behind, throws a shadow, and the floor mirrors it and ends in the dark.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createInk, toon } from './comic.js';

/** Outlines sharp edges so black cabinets remain visible on dark ground. */
export const RIM = new THREE.LineBasicMaterial({ color: 0x9d9db0, transparent: true });

const STYLES = {
    default: { ground: 0x0a0a0f, sky: 2.5, sun: 2, rim: 0x9d9db0, clear: 1, tone: THREE.NoToneMapping },
    pretty: { ground: 0x08080b, sky: 0, sun: 6, rim: 0xc8ccd8, clear: 0.12, tone: THREE.ACESFilmicToneMapping },
    lines: { ground: 0x0a0a0f, sky: 2.5, sun: 2, rim: 0xe8e8f0, clear: 1, tone: THREE.NoToneMapping },
    comic: { ground: 0x08080c, sky: 1.5, sun: 4.4, rim: 0x000000, clear: 0, tone: THREE.NoToneMapping },
};
export const NAMES = Object.keys(STYLES);
/** The faces of a drawing hide what is behind them, and leave the lines on them in front. */
const PAPER = new THREE.MeshBasicMaterial({ color: STYLES.lines.ground, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
/** The person has no edges to draw, so it is a flat shape there. */
const PERSON = {
    pretty: new THREE.MeshStandardMaterial({ color: 0x1b5236, roughness: 0.85 }),
    lines: new THREE.MeshBasicMaterial({ color: 0x3d6b52 }),
    comic: new THREE.MeshStandardMaterial({ color: 0x25a835 }),
};
/** Saturation and lightness of the others in the lobby, each in a hue of their own. */
const OTHERS = { default: [0.9, 0.68], pretty: [0.65, 0.25], lines: [0.4, 0.38], comic: [0.75, 0.45] };
const dyes = new Map();
function dyed(style, hue) {
    const name = `${style} ${hue}`;
    if (!dyes.has(name)) {
        const Material = style === 'lines' ? THREE.MeshBasicMaterial : THREE.MeshStandardMaterial;
        dyes.set(name, new Material({ color: new THREE.Color().setHSL(hue / 360, ...OTHERS[style], THREE.SRGBColorSpace) }));
    }

    return dyes.get(name);
}
/** Trusses, towers and stands come in a light grey, below white paint and far above black cabinets. What is metal already mirrors a dark room. */
const isAluminium = ({ color: { r, g, b }, metalness }) => metalness < 0.5 && Math.min(r, g, b) > 0.2 && Math.max(r, g, b) < 0.5;
/** The studio shows it as smooth metal with streaks of light along its tubes, and darker, because the light there is made for black cabinets. */
const ALUMINIUM = { metalness: 0.8, roughness: 0.25 };
const ALUMINIUM_SHADE = 0.42;
/** Radius of the floor, and how much of the mirror image it lets through. */
const FLOOR_M = 30;
const MIRROR = 0.3;
/** The lights reach this far around the wall, for the person and what is dragged. */
const AROUND_M = 3;

/** A round floor that fades towards its rim. */
function ground() {
    const geometry = new THREE.RingGeometry(0, FLOOR_M, 64, 24);
    const { position } = geometry.attributes;
    const colors = Array.from({ length: position.count }, (_, index) => {
        const far = Math.hypot(position.getX(index), position.getY(index)) / FLOOR_M;

        return [1, 1, 1, 1 - THREE.MathUtils.smoothstep(far, 0.05, 0.75)];
    });
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors.flat(), 4));
    const floor = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({
        color: 0x1e1e22, vertexColors: true, transparent: true, opacity: 1 - MIRROR, depthWrite: false,
    }));
    // Below the grid and what stands on it, and drawn before anything else that is see-through.
    floor.position.z = -0.003;
    floor.renderOrder = -1;
    floor.receiveShadow = true;

    return floor;
}

/**
 * @param {{renderer: THREE.WebGLRenderer, scene: THREE.Scene, wall: THREE.Group, figure: THREE.Object3D, others: THREE.Group, sky: THREE.Light, sun: THREE.DirectionalLight, isPlainer: boolean}} room
 *     with whether every style goes without shadows and mirror, which take the most time
 */
export function createStyles({ renderer, scene, wall, figure, others, sky, sun, isPlainer }) {
    const floor = ground();
    const ink = createInk(renderer);
    const mirrored = new THREE.Group();
    /** From behind, so that black cabinets stand out from the dark and throw a shadow towards who looks at them. */
    const back = new THREE.DirectionalLight(0xc4ceff, 5);
    back.position.set(5, 9, 7);
    const lights = [sun, back].map((lamp) => ({ lamp, from: lamp.position.clone().normalize() }));
    /** The material each part came with. */
    const own = new WeakMap();
    /** The same aluminium for the light of the studio. */
    const aluminium = new WeakMap();
    let worn = 'default';
    let studio = null;
    mirrored.scale.z = -1;
    scene.add(floor, mirrored, back, sun.target, back.target);
    scene.environmentIntensity = 0.7;
    // The light of the studio comes from above, and above is Z here.
    scene.environmentRotation.x = Math.PI / 2;
    own.set(floor, floor.material);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.autoUpdate = false;
    lights.forEach(({ lamp: { shadow } }) => {
        shadow.mapSize.set(2048, 2048);
        shadow.radius = 4;
        shadow.normalBias = 0.02;
    });

    const light = (name) => {
        const { ground: color, sky: above, sun: beam, rim, clear, tone } = STYLES[name];
        const pretty = name === 'pretty';
        if (pretty && !studio) {
            const maker = new THREE.PMREMGenerator(renderer);
            studio = maker.fromScene(new RoomEnvironment(), 0.04).texture;
            maker.dispose();
        }
        scene.background = new THREE.Color(color);
        scene.environment = pretty ? studio : null;
        sky.intensity = above;
        sun.intensity = beam;
        floor.visible = pretty || name === 'comic';
        back.visible = pretty;
        sun.castShadow = floor.visible && !isPlainer;
        back.castShadow = pretty && !isPlainer;
        // In the comic a shadow ends in a hard edge.
        sun.shadow.radius = name === 'comic' ? 0.5 : 4;
        RIM.color.set(rim);
        RIM.opacity = clear;
        // The comic takes them out of the picture and inks them afterwards.
        RIM.blending = name === 'comic' ? THREE.NoBlending : THREE.NormalBlending;
        renderer.toneMapping = tone;
    };
    /** A material as it is lit in the studio. */
    const inStudio = (material) => {
        if (isAluminium(material) && !aluminium.has(material)) {
            aluminium.set(material, Object.assign(material.clone(), ALUMINIUM));
            aluminium.get(material).color.multiplyScalar(ALUMINIUM_SHADE);
        }

        return aluminium.get(material) ?? material;
    };
    /** Gives every mesh what it wears in this style, or what it came with. */
    const clothe = (group, material) => group.traverse((node) => {
        if (node.isMesh) {
            own.has(node) || own.set(node, node.material);
            const plain = material ?? own.get(node);
            node.material = { comic: () => toon(plain, ink.stroke), pretty: () => inStudio(plain) }[worn]?.() ?? plain;
            node.castShadow = node.receiveShadow = true;
        }
    });
    /** Somebody else, see figure.js. They throw no shadow, because it would be worked out anew for each of their steps. */
    const clothePerson = (walker) => {
        const { body, visor, hue } = walker.userData;
        clothe(body, dyed(worn, hue));
        clothe(visor, null);
        walker.traverse((node) => { node.castShadow = false; });
    };
    const dress = () => {
        clothe(wall, worn === 'lines' ? PAPER : null);
        clothe(figure, PERSON[worn]);
        others.children.forEach(clothePerson);
        floor.material = worn === 'comic' ? toon(own.get(floor), ink.stroke, STYLES.comic.ground) : own.get(floor);
        mirrored.clear();
        if (worn === 'pretty' && !isPlainer) {
            wall.children.forEach((holder) => mirrored.add(holder.clone(true)));
            // The mirror image is faint, its outlines would be all that is seen of black cabinets.
            mirrored.traverse((node) => {
                node.castShadow = false;
                node.visible = !node.isLineSegments;
            });
        }
        const space = new THREE.Box3();
        wall.children.forEach(({ userData }) => space.union(userData.box));
        if (space.isEmpty()) {
            space.expandByPoint(new THREE.Vector3());
        }
        const middle = space.getCenter(new THREE.Vector3());
        const reach = space.getSize(new THREE.Vector3()).length() / 2 + AROUND_M;
        lights.forEach(({ lamp, from }) => {
            lamp.target.position.copy(middle);
            lamp.position.copy(middle).addScaledVector(from, 2 * reach);
            Object.assign(lamp.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.1, far: 4 * reach });
            lamp.shadow.camera.updateProjectionMatrix();
        });
        floor.position.setX(middle.x).setY(middle.y);
    };
    light(worn);

    return {
        wear(name) {
            worn = name;
            light(worn);
            dress();
        },
        /** After the wall has changed. */
        dress,
        clothePerson,
        simplify(wanted) {
            if (wanted !== isPlainer) {
                isPlainer = wanted;
                light(worn);
                dress();
            }
        },
        /** After the browser took the graphics away and gave them back. */
        renew() {
            studio = null;
            light(worn);
        },
        /** Something was moved without PHP. */
        shift(index, by) {
            mirrored.children[index]?.position.set(...by);
        },
        /** Draws the scene in the worn style, `moved` says that shadows may lie elsewhere. */
        draw(camera, moved) {
            renderer.shadowMap.needsUpdate ||= moved;
            // Seen level from the front there is no floor that could mirror.
            mirrored.visible = !camera.isOrthographicCamera || Math.abs(camera.getWorldDirection(new THREE.Vector3()).z) > 1e-6;
            if (worn === 'comic') {
                ink.draw(scene, camera, renderer.domElement.clientWidth);
            } else {
                renderer.render(scene, camera);
            }
        },
        /** Lets something be drawn plainly, whatever the room wears. */
        plainly(draw) {
            light('default');
            draw();
            light(worn);
        },
    };
}
