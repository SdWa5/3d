/** The room: models, cameras, the person for scale and the point under the pointer. Metres, Z up, front towards -Y. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { opened } from './angle.js';
import { GRID_M } from './drag.js';
import { createCrowd, createFigure } from './figure.js';
import { RIM, createStyles } from './styles.js';
import { createWalk, GONE_M } from './walk.js';

/** A model file is Y up, the room is Z up. */
const UPRIGHT = new THREE.Matrix4().makeRotationX(Math.PI / 2);
const GREEN = 0x7fe3aa;
/** Half of what a camera sees from bottom to top in front and plan. */
const HALF_VIEW_M = 5;
/** Where walking begins, in front of the wall, while nobody has put the person anywhere. */
const FIRST_LOOK_M = 5;
/** How far beside each other the people in a lobby begin. */
const BESIDE_M = 1;
/** What the sticks and triggers of a game pad do to the view in a second. */
const PAD_PIXELS_S = 700;
const PAD_RAD_S = 2;
const PAD_CLOSER_S = 0.35;
/** The closer the view of the room is to what it turns around, the slower it gets. With a pad it stays as fast as a walk. */
const PAD_SLOWEST_M_S = 3;
/** So close it takes that along, and goes on instead of coming to a halt. */
const PAD_NEAREST_M = 1;
/** The longer side of a picture of the view. */
const PICTURE_PX = 3840;
const loader = new GLTFLoader();
const models = new Map();

const around = ({ min, max }) => new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max));

/** A folded device uses its transport box. */
function block([width, depth, height]) {
    const geometry = new THREE.BoxGeometry(width, height, depth).translate(0, height / 2, 0);

    return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0x39424c }));
}

/** Outlines sharp edges so black cabinets remain visible on dark ground. */
function rimmed(object) {
    const meshes = [];
    object.traverse((node) => node.isMesh && meshes.push(node));
    meshes.forEach((mesh) => mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 30), RIM)));

    return object;
}

/** A folded device looks different from the same one in use. */
const kindOf = ({ device, packed }) => (packed ? `${device} packed` : device);

/** Share successful loads by kind and clone their meshes for each wall. */
async function model(cabinet) {
    const kind = kindOf(cabinet);

    if (!models.has(kind)) {
        models.set(kind, cabinet.packed
            ? rimmed(block(cabinet.size_m))
            : loader.loadAsync(`/models/${cabinet.device}.glb`).then(({ scene }) => rimmed(scene)).catch(() => {
                models.delete(kind);
                throw new Error(`Could not load ${cabinet.device}. Try again.`);
            }));
    }

    return models.get(kind);
}

/** Puts a model where PHP says its cabinet is. A wind-up stand sinks stage by stage, any other tower is stretched. */
function placed(object, { id, matrix, position_m: position, box, size_m: size, stretch }) {
    let stages = 0;
    object.traverse((node) => { stages = node.userData.sdwa5_mast_stages ?? stages; });
    const sunk = size[2] / stretch - size[2];

    if (stages > 0) {
        object.traverse((node) => { node.position.y -= sunk * (node.userData.sdwa5_stage ?? 0) / stages; });
    } else {
        object.scale.y *= stretch;
    }

    const pose = new THREE.Group();
    pose.matrixAutoUpdate = false;
    pose.matrix.set(
        ...matrix[0], position[0],
        ...matrix[1], position[1],
        ...matrix[2], position[2],
        0, 0, 0, 1,
    ).multiply(UPRIGHT);
    pose.add(object);
    const holder = new THREE.Group().add(pose);
    holder.userData = { id, box: around(box) };

    return holder;
}

/**
 * The floor, 40 × 40 m in pieces of 1 m. A long line ends behind the camera, and without a graphics card browsers draw
 * such a line wrong or not at all.
 */
function floor() {
    const points = [];
    const colours = [];

    for (let line = -20; line <= 20; line += GRID_M) {
        const { r, g, b } = new THREE.Color(line === 0 ? 0x4a4a60 : 0x252532);
        for (let from = -20; from < 20; from += 1) {
            points.push(line, from, 0, line, from + 1, 0, from, line, 0, from + 1, line, 0);
            colours.push(r, g, b, r, g, b, r, g, b, r, g, b);
        }
    }

    const geometry = new THREE.BufferGeometry()
        .setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
        .setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));

    // Nothing lies below it, and whoever reads the depth of the picture wants to know what stands there.
    return new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ vertexColors: true, depthWrite: false }));
}

/** 2 × 2 m of the grid. */
function patch() {
    const points = [];
    for (let line = -1; line <= 1; line += GRID_M) {
        points.push(line, -1, 0, line, 1, 0, -1, line, 0, 1, line, 0);
    }

    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
}

function orthographic(position, up) {
    const camera = new THREE.OrthographicCamera(-HALF_VIEW_M, HALF_VIEW_M, HALF_VIEW_M, -HALF_VIEW_M, 0.1, 200);
    camera.position.set(...position);
    camera.up.set(...up);

    return camera;
}

/**
 * @param {{fov: number, fast: boolean, walk: number, speed: number, turned: boolean}} settings the field of view in
 *     degrees as `opened` takes it, whether speed counts more than looks, and the three of the walk
 * @throws {Error} when the browser has no WebGL 2
 */
export function createRoom(canvas, settings) {
    // Smooth edges and the choice between two graphics cards are fixed as long as the page is open.
    const renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: !settings.fast,
        powerPreference: settings.fast ? 'low-power' : 'high-performance',
    });
    const sharpen = () => renderer.setPixelRatio(Math.min(window.devicePixelRatio, settings.fast ? 1 : 2));

    const wall = new THREE.Group();
    const marks = new THREE.Group();
    const figure = createFigure(GREEN);
    /** The others in the lobby who walk. */
    const others = new THREE.Group();
    const grid = floor();
    const light = new THREE.DirectionalLight(0xffffff, 2);
    light.position.set(-4, -8, 10);
    const sky = new THREE.HemisphereLight(0xffffff, 0x445566, 2.5);
    const scene = new THREE.Scene().add(sky, light, grid, figure, others, wall, marks);
    const styles = createStyles({ renderer, scene, wall, figure, others, sky, sun: light, isPlainer: settings.fast });

    const perspective = new THREE.PerspectiveCamera(settings.fov, 1, 0.1, 200);
    perspective.position.set(-4, -9, 4);
    perspective.up.set(0, 0, 1);
    const views = {
        room: { camera: perspective, from: new THREE.Vector3(-0.4, -0.9, 0.35).normalize() },
        front: { camera: orthographic([0, -50, 0], [0, 0, 1]), from: new THREE.Vector3(0, -1, 0) },
        plan: { camera: orthographic([0, 0, 50], [0, 1, 0]), from: new THREE.Vector3(0, 0, 1) },
    };
    let active = views.room;
    /** Whether the whole wall is in sight since `fit`. Then it stays so while the room changes its size. */
    let whole = false;
    /** Hears of every picture while somebody walks, before it is drawn. */
    let seen = () => {};
    /** Whether the person was to be seen in the last picture. */
    let stood = true;
    /** Only the eyes moving leaves the shadows where they are. */
    const draw = (moved = true) => {
        seen();
        styles.draw(active.camera, moved || stood !== figure.visible);
        stood = figure.visible;
        canvas.dataset.person = figure.position.toArray().map((value) => value.toFixed(2)).join();
    };
    /** Ends a walk. Before that, nobody walks. */
    let ended = () => {};
    let act = () => {};
    const walk = createWalk(canvas, { figure, wall, draw: () => draw(false), end: () => ended(), act: (...what) => act(...what) }, settings);
    const isWalking = () => active.camera === walk.camera;
    /** How many of the others were in the last picture. */
    let met = 0;
    const crowd = createCrowd(others, styles.clothePerson, () => {
        canvas.dataset.others = others.children.map(({ position }) => position.toArray().map((value) => value.toFixed(1)).join()).join(' ');
        const isNew = others.children.length > met;
        met = others.children.length;
        if (isNew && whole) {
            // Whoever has not turned to anything yet sees them come.
            room.fit();
        } else if (!walk.isMoving()) {
            // Who walks here gets a picture of everything with the next step anyway.
            draw(false);
        }
    });
    /** Whether somebody has put the person somewhere. Until then it stands beside the wall. */
    let put = false;
    // A phone can take the graphics from a page in the background. What was there is drawn once they are back.
    canvas.addEventListener('webglcontextrestored', () => {
        styles.renew();
        draw();
    });

    for (const view of Object.values(views)) {
        view.controls = new OrbitControls(view.camera, canvas);
        view.controls.enabled = view === active;
        view.controls.addEventListener('change', () => draw(false));
        view.controls.addEventListener('start', () => { whole = false; });
        if (view !== active) {
            view.controls.enableRotate = false;
            view.controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
            view.controls.touches.ONE = THREE.TOUCH.PAN;
        }
    }
    views.room.controls.maxPolarAngle = Math.PI / 2;

    /** Sets how far both views with depth open, which hangs on the settings and on the shape of the room. */
    const open = () => {
        perspective.fov = opened(settings.fov, perspective.aspect);
        perspective.updateProjectionMatrix();
        walk.set(settings);
    };

    new ResizeObserver(() => {
        const { clientWidth: width, clientHeight: height } = canvas;
        // Another one when somebody has zoomed the page.
        sharpen();
        renderer.setSize(width, height, false);
        for (const { camera } of [...Object.values(views), walk]) {
            camera.aspect = width / height;
            if (camera.isOrthographicCamera) {
                camera.right = HALF_VIEW_M * camera.aspect;
                camera.left = -camera.right;
            }
            camera.updateProjectionMatrix();
        }
        open();
        whole ? room.fit() : draw();
    }).observe(canvas);

    const ray = new THREE.Raycaster();
    const aim = (x, y) => {
        // A pad can have moved it since the last picture.
        active.camera.updateMatrixWorld();
        ray.setFromCamera(new THREE.Vector2(x, y), active.camera);
    };

    /** Whether the ray meets a face. A hit among thousands of outlines takes longer to find than they take to draw. */
    const solid = (cabinet) => {
        let hit = false;
        cabinet.traverse((node) => {
            hit ||= node.isMesh && ray.intersectObject(node, false).length > 0;
        });

        return hit;
    };

    /** The side on which the ray enters a box, such as [-1, 0, 0] for its left. */
    const entry = (box) => {
        const point = ray.ray.intersectBox(box, new THREE.Vector3()) ?? new THREE.Vector3(NaN, NaN, NaN);
        const meets = (side) => side.toArray().map((value, axis) => Math.abs(value - point.getComponent(axis)) < 1e-6);
        const [low, high] = [meets(box.min), meets(box.max)];

        return low.map((met, axis) => high[axis] - met);
    };

    /** The box of an item where it is shown, also while it is dragged or ahead of PHP. */
    const boxAt = ({ userData, position }) => userData.box.clone().translate(position);

    /** What the hand holds, see-through where it would stand, with a piece of the grid below it. */
    const hand = new THREE.Group();
    const frame = new THREE.Box3Helper(new THREE.Box3(), GREEN);
    const aimed = new THREE.Box3Helper(new THREE.Box3(), 0xffffff);
    const mesh = new THREE.LineSegments(patch(), new THREE.LineBasicMaterial({ color: GREEN, transparent: true, opacity: 0.45 }));
    const glass = new THREE.MeshStandardMaterial({ color: GREEN, transparent: true, opacity: 0.4, depthWrite: false });
    const shapes = new Map();
    const pose = new THREE.Group();
    pose.matrixAutoUpdate = false;
    hand.add(frame, mesh, pose);
    hand.visible = aimed.visible = false;
    scene.add(hand, aimed);

    /** The model of a device as glass. It appears once it is loaded, the box around it is there at once. */
    const shape = ({ id, size_m, packed }) => {
        const kind = kindOf({ device: id, packed });
        if (!shapes.has(kind)) {
            shapes.set(kind, null);
            model({ device: id, size_m, packed }).then((object) => {
                const copy = object.clone(true);
                copy.traverse((node) => {
                    if (node.isMesh) {
                        node.material = glass;
                    }
                });
                shapes.set(kind, copy);
                draw();
            }).catch(() => shapes.delete(kind));
        }

        return shapes.get(kind);
    };

    const room = {
        set(changed) {
            settings = changed;
            sharpen();
            styles.simplify(settings.fast);
            open();
            whole ? room.fit() : draw();
        },
        /**
         * Looks through the eyes of the person, until `done` is called.
         *
         * @param {() => void} done
         * @param {() => void} look hears of every picture before it is drawn
         * @param {(what: string, value?: number) => void} press hears what keys and mouse ask for
         */
        walk(done, look, press) {
            act = press;
            const before = active;
            active.controls.enabled = false;
            active = { camera: walk.camera, controls: {} };
            ended = () => {
                ended = () => {};
                seen = () => {};
                hand.visible = aimed.visible = false;
                walk.stop();
                active = before;
                active.controls.enabled = true;
                draw();
                done();
            };
            const box = new THREE.Box3().setFromObject(wall);
            const middle = box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3());
            if (!put) {
                figure.position.set(middle.x, middle.y - FIRST_LOOK_M, 0);
                while (others.children.some(({ position }) => position.distanceTo(figure.position) < BESIDE_M * 0.9)) {
                    figure.position.x += BESIDE_M;
                }
            }
            // From here on, a change of the wall leaves the person where it is.
            put = true;
            seen = look;
            walk.start(middle);
        },
        pause: walk.pause,
        /** Catches the mouse again after it was let go for the list. */
        resume: walk.resume,
        /** Whether the person has no hand on an edge. */
        free: walk.free,
        /** The room the person takes up. */
        body() {
            const { x, y, z } = figure.position;

            return { min: [x - 0.25, y - 0.25, z], max: [x + 0.25, y + 0.25, z + walk.height()] };
        },
        refresh: draw,
        /** Where the person is: across, back and up in metres, the direction in radians from the back to the right, and what it does. */
        whereabouts() {
            const [turn, doing] = walk.bearing();

            return [...[...figure.position.toArray(), turn].map((value) => Number(value.toFixed(2))), doing];
        },
        /** Shows where the others in the lobby walk. */
        meet: crowd.show,
        /** The point this many metres ahead of the eyes. */
        gaze(far) {
            aim(0, 0);

            return ray.ray.at(far, new THREE.Vector3()).toArray();
        },
        /** What the eyes look at within some metres, of the cabinets that count: one with the side of its box, or a place on the floor. */
        ahead(limit, counts) {
            aim(0, 0);
            ray.far = limit;
            const { origin } = ray.ray;
            const boxes = wall.children
                .filter(({ userData }) => counts(userData.id))
                .map((cabinet) => ({ ...cabinet.userData, cabinet, point: ray.ray.intersectBox(cabinet.userData.box, new THREE.Vector3()) }))
                .filter(({ point }) => point !== null && origin.distanceTo(point) < limit)
                .sort((a, b) => origin.distanceTo(a.point) - origin.distanceTo(b.point));
            const met = boxes.find(({ cabinet }) => solid(cabinet));
            ray.far = Infinity;
            const floor = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), new THREE.Vector3());
            if (!met && floor && origin.distanceTo(floor) < limit) {
                return { point: floor.toArray() };
            }
            // Between the bars of a truss the box around it counts.
            const hit = met ?? boxes[0];

            return hit ? { id: hit.id, point: hit.point.toArray(), side: entry(hit.box) } : null;
        },
        /** Shows a device where it would stand, or nothing, and a frame around what one looks at. Does not draw by itself. */
        offer(place, id) {
            const target = wall.children.find(({ userData }) => userData.id === id);
            aimed.visible = target !== undefined;
            if (target) {
                aimed.box.copy(target.userData.box).expandByScalar(0.005);
            }
            hand.visible = place !== null;
            canvas.dataset.offer = JSON.stringify(place && { ...place, device: place.device.id });
            canvas.dataset.aimed = id ?? '';
            if (place) {
                const { device, box, at, free, stretch } = place;
                const object = shape(device);
                frame.box.copy(around(box));
                [frame.material, mesh.material, glass].forEach((material) => material.color.set(free ? GREEN : 0xff6b66));
                const [x, y] = [0, 1].map((axis) => (box.min[axis] + box.max[axis]) / 2);
                mesh.position.set(Math.round(x / GRID_M) * GRID_M, Math.round(y / GRID_M) * GRID_M, box.min[2] + 0.004);
                pose.clear();
                if (object) {
                    pose.add(object);
                }
                const way = [place.pitch, place.roll, place.yaw].map((angle) => THREE.MathUtils.degToRad(angle));
                pose.matrix.makeRotationFromEuler(new THREE.Euler(...way, 'ZXY')).setPosition(...at).multiply(UPRIGHT)
                    .scale(new THREE.Vector3(1, stretch, 1));
            }
        },
        /** Draws a device alone into a small canvas. */
        async portrait({ id, size_m }, into) {
            const [width, depth, height] = size_m;
            const studio = new THREE.Scene().add(new THREE.HemisphereLight(0xffffff, 0x445566, 3), (await model({ device: id, size_m })).clone(true));
            studio.background = new THREE.Color(0x12121b);
            const sun = new THREE.DirectionalLight(0xffffff, 3);
            sun.position.set(-2, 3, 4);
            const camera = new THREE.PerspectiveCamera(20, 1, 0.1, 100);
            const away = Math.hypot(width, depth, height) / 2 / Math.sin(THREE.MathUtils.degToRad(10));
            camera.position.set(-0.5, 0.35, 1).setLength(away).add(new THREE.Vector3(0, height / 2, 0));
            camera.lookAt(0, height / 2, 0);
            const whole = renderer.getSize(new THREE.Vector2());
            const size = Math.min(into.width, whole.x, whole.y);
            const pixels = size * renderer.getPixelRatio();
            renderer.setScissorTest(true);
            renderer.setScissor(0, 0, size, size);
            renderer.setViewport(0, 0, size, size);
            styles.plainly(() => renderer.render(studio.add(sun), camera));
            into.getContext('2d').drawImage(canvas, 0, canvas.height - pixels, pixels, pixels, 0, 0, into.width, into.height);
            renderer.setScissorTest(false);
            renderer.setViewport(0, 0, whole.x, whole.y);
            draw();
        },
        /** Draws the room in another style from now on. */
        wear(name) {
            styles.wear(name);
            draw();
        },
        /**
         * Draws the view once more as a large picture, without the marks and the hand, which only help to work.
         *
         * @returns {Promise<Blob>} a PNG
         */
        async picture() {
            if (renderer.getContext().isContextLost()) {
                throw new Error('The browser restarts its graphics. Try the picture again in a moment.');
            }
            const { clientWidth: width, clientHeight: height } = canvas;
            const ratio = renderer.getPixelRatio();
            const helpers = [marks, hand, aimed].filter(({ visible }) => visible);
            helpers.forEach((helper) => { helper.visible = false; });
            renderer.setDrawingBufferSize(width, height, PICTURE_PX / Math.max(width, height));
            if (renderer.getContext().drawingBufferWidth < canvas.width) {
                // The graphics have no room for it, so it becomes as large as the view itself.
                renderer.setDrawingBufferSize(width, height, ratio);
            }
            styles.draw(active.camera, false);
            // It is copied at once, so the room can take back its size before anybody sees the other one.
            const made = new Promise((resolve, reject) => {
                canvas.toBlob((png) => (png ? resolve(png) : reject(new Error('This browser could not make the picture'))));
            });
            helpers.forEach((helper) => { helper.visible = true; });
            renderer.setDrawingBufferSize(width, height, ratio);
            draw(false);

            return made;
        },
        rest() {
            ended();
        },
        duck: walk.duck,
        /** Where the right of the view points in the plan. */
        right: () => new THREE.Vector3().setFromMatrixColumn(active.camera.matrixWorld, 0).toArray().slice(0, 2),
        /**
         * Takes what a game pad does: who walks gets it, else the left stick moves the view, the right one turns it, and LT
         * and RT go back and closer.
         */
        steer(pad) {
            if (isWalking()) {
                walk.steer(pad);

                return;
            }
            const { camera, controls } = active;
            const far = Math.max(0.001, camera.position.distanceTo(controls.target));
            /** How much faster than the distance would have it, for a speed in metres per second and metre of distance. */
            const faster = (speed) => (camera === perspective ? Math.max(1, PAD_SLOWEST_M_S / (speed * far)) : 1);
            const seen = 2 * Math.tan(THREE.MathUtils.degToRad(perspective.fov / 2));
            const pixels = PAD_PIXELS_S * faster(PAD_PIXELS_S * seen / canvas.clientHeight);
            // Half way there the stick does a quarter, to aim well.
            const [aside, up] = pad.left.map((value) => value * Math.hypot(...pad.left) * pixels * pad.seconds);
            const [round, over] = pad.right.map((value) => value * PAD_RAD_S * pad.seconds);
            const pull = pad.pulled[1] - pad.pulled[0];
            if (!controls.enabled || [aside, up, round, over, pull].every((value) => value === 0)) {
                return;
            }
            whole = false;
            controls.pan(-aside, up);
            if (controls.enableRotate) {
                controls.rotateLeft(-round);
                controls.rotateUp(over);
            }
            if (camera !== perspective) {
                controls.dollyIn(PAD_CLOSER_S ** (pull * pad.seconds));

                return;
            }
            const speed = -Math.log(PAD_CLOSER_S);
            const way = pull * speed * far * faster(speed) * pad.seconds;
            const along = way > 0 ? Math.max(0, PAD_NEAREST_M - far + way) : 0;
            const ahead = camera.getWorldDirection(new THREE.Vector3());
            const step = ahead.clone().multiplyScalar(along);
            // On the floor it glides on.
            step.z = Math.max(step.z, Math.min(0, -controls.target.z));
            controls.target.add(step);
            camera.position.addScaledVector(ahead, way - along).add(step);
            controls.update();
        },
        /** Where the pointer meets the person, null when it does not or when a cabinet stands before it. */
        meets(x, y) {
            aim(x, y);
            const [person] = ray.intersectObject(figure, true);
            if (!person) {
                return null;
            }
            ray.far = person.distance;
            const isCovered = wall.children.some((cabinet) => ray.ray.intersectsBox(boxAt(cabinet)) && solid(cabinet));
            ray.far = Infinity;

            return isCovered ? null : person.point.toArray();
        },
        /** Moves the person over the floor by the point where it is held, and returns where that point is then. */
        carry(x, y, held) {
            const to = room.follow(x, y, held);
            if (to === null) {
                return held;
            }
            const [across, back] = to.map((value, axis) => value - held[axis]);
            figure.position.set(figure.position.x + across, figure.position.y + back, 0);
            put = true;
            draw();

            return to;
        },
        /** Another wall brings the person back beside it, unless it walks. */
        bringBack() {
            put = isWalking();
        },
        look(name) {
            ended();
            active.controls.enabled = false;
            active = views[name];
            active.controls.enabled = true;
            draw();
        },
        /** Dragging a cabinet must not turn the room. */
        hold(still) {
            active.controls.enabled = !still;
        },
        showGrid(shown) {
            grid.visible = shown;
            draw();
        },
        /** Shows the whole wall and all others in every view, and the person until somebody has moved it. Who walks goes on. */
        fit() {
            const box = new THREE.Box3().setFromObject(wall);
            if (!put || box.isEmpty()) {
                box.expandByObject(figure);
            }
            box.expandByObject(others);
            if (wall.children.length === 0) {
                // As wide as a small stage, so the first speakers stand in sight.
                box.expandByVector(new THREE.Vector3(2, 0, 0));
            }
            const centre = box.getCenter(new THREE.Vector3());
            const radius = box.getSize(new THREE.Vector3()).length() / 2;
            for (const { camera, controls, from } of Object.values(views)) {
                const narrow = Math.min(1, camera.aspect);
                const half = Math.atan(Math.tan(THREE.MathUtils.degToRad(perspective.fov / 2)) * narrow);
                camera.position.copy(centre).addScaledVector(from, camera.isOrthographicCamera ? 50 : radius / Math.sin(half));
                camera.zoom = camera.isOrthographicCamera ? HALF_VIEW_M * narrow / radius : 1;
                camera.updateProjectionMatrix();
                controls.target.copy(centre);
                controls.update();
            }
            whole = true;
            draw();
        },
        /**
         * Loads and places the models of a wall without showing them yet.
         *
         * @param {object[]} cabinets as PHP answers them
         * @param {AbortSignal} signal stops stale progress and cloning
         * @param {(loaded: number, all: number) => void} progress hears how many kinds of models are here
         * @returns {Promise<THREE.Group[]>} for `show`
         */
        async build(cabinets, progress, signal) {
            const kinds = new Map(cabinets.map((cabinet) => [kindOf(cabinet), cabinet]));
            let loaded = 0;
            progress(loaded, kinds.size);
            let active = true;
            try {
                await Promise.all([...kinds.values()].map(async (cabinet) => {
                    await model(cabinet);
                    signal.throwIfAborted();
                    if (active) {
                        loaded += 1;
                        progress(loaded, kinds.size);
                    }
                }));
            } finally {
                active = false;
            }

            signal.throwIfAborted();

            return Promise.all(cabinets.map(async (cabinet) => placed((await model(cabinet)).clone(true), cabinet)));
        },
        /** Replaces the wall. What was dragged stands again where PHP put it. */
        show(models) {
            wall.clear();
            models.forEach((holder) => {
                holder.position.set(0, 0, 0);
                wall.add(holder);
            });
            styles.dress();
            if (!put) {
                figure.position.x = 0.5 + (models.length ? Math.max(...models.map(({ userData }) => userData.box.max.x)) : 0);
                figure.position.y = models.length ? Math.min(...models.map(({ userData }) => userData.box.min.y)) : 0;
            }
            walk.land();
            draw();
        },
        /** Moves one cabinet away from where PHP put it, while it is dragged. */
        shift(id, by) {
            const index = wall.children.findIndex((holder) => holder.userData.id === id);
            wall.children[index]?.position.set(...by);
            styles.shift(index, by);
            draw();
        },
        /** Takes a cabinet out of the room while somebody carries it, or puts it back. Whoever stands there by then stands on it. */
        take(id, isGone) {
            const holder = wall.children.find(({ userData }) => userData.id === id);
            if (!holder) {
                return;
            }
            room.shift(id, isGone ? [0, 0, GONE_M] : [0, 0, 0]);
            const { min, max } = holder.userData.box;
            const body = room.body();
            if (!isGone && ['x', 'y', 'z'].every((axis, index) => min[axis] < body.max[index] && body.min[index] < max[axis])) {
                figure.position.z = max.z;
            }
            walk.land();
        },
        /** Draws boxes around cabinets, `[box, color]` each. */
        mark(boxes) {
            marks.children.forEach(({ geometry, material }) => { geometry.dispose(); material.dispose(); });
            marks.clear();
            boxes.forEach(([box, color]) => {
                const space = around(box);
                // Seen through everything in front of it, because an item inside a stack hides all its edges.
                const fill = new THREE.Mesh(
                    new THREE.BoxGeometry(...space.getSize(new THREE.Vector3())),
                    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, depthTest: false, depthWrite: false }),
                );
                space.getCenter(fill.position);
                marks.add(new THREE.Box3Helper(space, color), fill);
            });
            draw();
        },
        /**
         * @param {number} x from -1 at the left edge to 1
         * @param {number} y from -1 at the bottom edge to 1
         * @returns {{id: string, point: number[], side: number[]}|null} the item under the pointer, where it was hit
         *     and the side of its box that faces the pointer, as a direction
         */
        pick(x, y) {
            aim(x, y);
            const hit = ray.intersectObject(wall, true).find(({ object }) => object.isMesh);
            let node = hit?.object;
            while (node && node.userData.id === undefined) {
                node = node.parent;
            }

            if (node) {
                return { id: node.userData.id, point: hit.point.toArray(), side: entry(boxAt(node)) };
            }

            // A truss is mostly gaps, so where the pointer goes through everything, the boxes around the items count.
            const { origin } = ray.ray;
            const [near] = wall.children
                .map((holder) => ({ id: holder.userData.id, box: boxAt(holder) }))
                .map(({ id, box }) => ({ id, box, point: ray.ray.intersectBox(box, new THREE.Vector3()) }))
                .filter(({ point }) => point !== null)
                .sort((a, b) => origin.distanceTo(a.point) - origin.distanceTo(b.point));

            return near ? { id: near.id, point: near.point.toArray(), side: entry(near.box) } : null;
        },
        /** Metres across and back that some pixels are at a point, 0 for a direction this view looks along. */
        span(pixels, point) {
            const shown = (x, y) => new THREE.Vector3(point[0] + x, point[1] + y, point[2]).project(active.camera)
                .multiply(new THREE.Vector3(canvas.clientWidth / 2, canvas.clientHeight / 2, 0));

            return [shown(0.01, 0), shown(0, 0.01)].map((moved) => {
                const wide = moved.distanceTo(shown(0, 0));

                return wide < 1e-6 ? 0 : 0.01 * pixels / wide;
            });
        },
        /** The pointer on the level plane through a point, or on the upright one in the front view. */
        follow(x, y, through) {
            aim(x, y);
            const normal = active === views.front ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
            const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, new THREE.Vector3(...through));

            return ray.ray.intersectPlane(plane, new THREE.Vector3())?.toArray() ?? null;
        },
    };

    return room;
}
