/**
 * The comic style: light in hard steps, hatched shadows, and uneven ink lines with a rim of paper around everything that stands there,
 * like the frames and the torn edges of sdwa5.org.
 *
 * Materials do the light and the hatching. The lines need the finished picture, because the outline of a round thing is no edge of it.
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

const PAPER = 0xd9d3c6;
/** The headlines of the site have a second print in it, a little beside the first. */
const RED = 0xe5231f;
/** Three steps from shadow to light. */
const STEPS = new THREE.DataTexture(new Uint8Array([70, 120, 255]), 3, 1, THREE.RedFormat);
STEPS.needsUpdate = true;
/** Black paint gets some of it, or no ink could be seen on it. */
const LIFT = new THREE.Color(0x8f97ad);
/** From one stroke to the next, in pixels of the page. */
const STROKE_PX = 4;
const made = new WeakMap();

/** Counted in whole numbers: a rounded one comes out differently on both sides of a cell's border, and lines and strokes break there. */
const NOISE = /* glsl */`
    float dice(vec2 cell) {
        uvec2 at = uvec2(ivec2(cell));
        uint mixed = (at.x * 0x9E3779B1u) ^ (at.y * 0x85EBCA77u);
        mixed = (mixed ^ (mixed >> 15)) * 0x2C1B3C6Du;
        return float((mixed ^ (mixed >> 13)) >> 8) / 16777215.;
    }
    float noise(vec2 at) {
        vec2 cell = floor(at), t = smoothstep(0., 1., fract(at));
        return mix(mix(dice(cell), dice(cell + vec2(1, 0)), t.x), mix(dice(cell + vec2(0, 1)), dice(cell + 1.), t.x), t.y);
    }`;
/**
 * Strokes lie on the surface and keep their width in the view. From afar every second one shrinks away, so they never get closer than
 * a few pixels, and the others stay where they are.
 */
const HATCH = /* glsl */`
    varying vec3 spot;
    uniform float stroke;
    ${NOISE}
    float hatched(vec2 at, float dark) {
        float slant = at.x + at.y;
        float level = log2(1. / (max(fwidth(slant), 1e-6) * stroke)), many = exp2(floor(level)), next = fract(level);
        float lines = slant * many, number = floor(lines + .5);
        float grown = mod(number, 2.) < 1. ? 1. : smoothstep(0., 1., next);
        float worn = smoothstep(.1, .6, noise(vec2(number / many * 61., (at.x - at.y) * 2.3)));
        float width = .2 * exp2(1. - next) * dark * grown * worn, soft = fwidth(lines) * .7;
        return width < .02 ? 0. : 1. - smoothstep(width - soft, width + soft, abs(lines - number));
    }`;

/** What a material looks like in the comic. The floor is dark, so its shadows are hatched in the colour of paper. */
export function toon(material, stroke, floor = null) {
    if (!made.has(material)) {
        const { color, map, side, vertexColors, transparent, opacity, depthWrite } = material;
        const drawn = new THREE.MeshToonMaterial({
            color: floor ?? color.clone().lerp(LIFT, 0.2), map, side, vertexColors, transparent, opacity, depthWrite,
            gradientMap: STEPS, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
        });
        drawn.onBeforeCompile = (shader) => {
            shader.uniforms.stroke = stroke;
            shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec3 spot;\nvoid main() {')
                .replace('#include <project_vertex>', '#include <project_vertex>\nspot = (modelMatrix * vec4(transformed, 1.)).xyz;');
            shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${HATCH}\nvoid main() {`)
                .replace('#include <opaque_fragment>', /* glsl */`
                    vec3 own = abs(inverseTransformDirection(normal, viewMatrix));
                    vec2 on = own.z > max(own.x, own.y) ? spot.xy : own.y > own.x ? spot.xz : spot.yz;
                    float lit = dot(reflectedLight.directDiffuse, vec3(1.)) / max(dot(diffuseColor.rgb, vec3(1.)), 1e-4);
                    float dark = 1. - smoothstep(.05, .75, lit);
                    ${floor
                        ? `outgoingLight = mix(diffuseColor.rgb, vec3(${new THREE.Color(PAPER).toArray().map((part) => part.toFixed(3)).join()}) * .35, hatched(on, dark));`
                        : `// Some strokes on lit faces too, in patches, as if they were worn there.
                    dark = max(dark, .6 * smoothstep(.5, .85, noise(on * 1.7)));
                    outgoingLight *= 1. - .85 * hatched(on, dark);`}
                    #include <opaque_fragment>`);
        };
        drawn.customProgramCacheKey = () => `comic ${floor}`;
        made.set(material, drawn);
    }

    return made.get(material);
}

/** Draws the lines into the finished picture. Edges of the models come in it as holes, outlines are where the depth jumps. */
export function createInk(renderer) {
    const size = new THREE.Vector2();
    const drawn = new THREE.WebGLRenderTarget(1, 1, { samples: 4, depthTexture: new THREE.DepthTexture(1, 1, THREE.FloatType) });
    drawn.texture.colorSpace = THREE.SRGBColorSpace;
    const inked = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    const uniforms = {
        seen: { value: drawn.texture }, deep: { value: drawn.depthTexture }, size: { value: size }, scale: { value: 1 },
        near: { value: 0.1 }, far: { value: 200 }, grain: { value: 1 }, flatView: { value: false },
        paper: { value: new THREE.Color(PAPER) }, second: { value: new THREE.Color(RED) },
    };
    const ink = new FullScreenQuad(new THREE.ShaderMaterial({
        uniforms,
        depthTest: false,
        depthWrite: false,
        vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: /* glsl */`
            varying vec2 at;
            uniform sampler2D seen;
            uniform highp sampler2D deep;
            uniform vec2 size;
            uniform vec3 paper, second;
            uniform float scale, near, far, grain;
            uniform bool flatView;
            ${NOISE}
            float metres(float depth) { return flatView ? mix(near, far, depth) : near * far / (far - depth * (far - near)); }
            /** What a length in metres is in pixels of the page there. */
            float pixels(float length, float depth) { return length / (grain * (flatView ? 1. : metres(depth))); }
            /** How much of a rim lies here around what stands there, and whether something else stands close on the other side. */
            vec2 rim(vec2 here) {
                float found = 0., widest = 0.;
                vec2 pull = vec2(0.);
                float reach = 3.4 * scale;
                int count = int(ceil(max(28., reach * reach * .8)));
                for (int i = 0; i < count; i++) {
                    float away = sqrt((float(i) + .5) / float(count)) * reach, turn = float(i) * 2.39996;
                    vec2 way = vec2(cos(turn), sin(turn));
                    float other = texture(deep, here + away * way / size).r;
                    if (other < 1.) {
                        float wide = clamp(pixels(.024, other), 1.3, 3.4) * scale;
                        float part = 1. - smoothstep(.7 * wide, wide, away);
                        found = max(found, part);
                        pull += way * part;
                        widest = max(widest, wide);
                    }
                }
                float gap = 0.;
                for (float far = .5; found > 0. && far < 2.1; far += .5) {
                    gap = max(gap, texture(deep, here - far * widest * normalize(pull + 1e-6) / size).r < 1. ? 1. : 0.);
                }
                return vec2(found, gap);
            }
            void main() {
                vec2 point = at * size / scale;
                vec2 shake = vec2(noise(point / 17.), noise(point / 17. + 40.)) - .5;
                vec2 here = at + shake * 1.6 * scale / size;
                float mine = texture(deep, here).r;
                vec3 color = texture(seen, at).rgb;
                color = max(vec3(0.), mix(vec3(dot(color, vec3(.2126, .7152, .0722))), color, 1.45));
                if (mine == 1.) {
                    vec2 print = rim(here + vec2(-3.2, 2.6) * scale / size), outline = rim(here);
                    color = mix(color, second, print.x * (1. - print.y));
                    // A narrow gap between two things is a line of ink and no outline.
                    color = mix(color, outline.y > 0. ? vec3(.0015) : paper, outline.x);
                } else {
                    // Ink gets finer with the distance, or small parts would drown in it.
                    float reach = clamp(pixels(.0055, mine), .9, 2.) * scale, ink = 0.;
                    int count = int(ceil(reach * reach * .8)) + 3;
                    for (int i = 0; i < count; i++) {
                        float away = sqrt((float(i) + .5) / float(count)) * reach, turn = float(i) * 2.39996;
                        vec2 to = here + away * vec2(cos(turn), sin(turn)) / size;
                        float other = texture(deep, to).r;
                        ink = max(ink, other == 1. || metres(mine) - metres(other) > .12 ? 1. : 1. - texture(seen, to).a);
                    }
                    color = mix(color, vec3(.0015), smoothstep(.25, .6, ink));
                }
                gl_FragColor = sRGBTransferOETF(vec4(color, 1.));
            }`,
    }));
    // Whether something stands somewhere is yes or no for each pixel, so the lines are jagged until this has gone over them.
    const smooth = new FullScreenQuad(new THREE.ShaderMaterial({ ...FXAAShader, uniforms: THREE.UniformsUtils.clone(FXAAShader.uniforms) }));
    smooth.material.uniforms.tDiffuse.value = inked.texture;
    const stroke = { value: STROKE_PX };

    return {
        stroke,
        draw(scene, camera, width) {
            renderer.getDrawingBufferSize(size);
            if (drawn.width !== size.x || drawn.height !== size.y) {
                // A large picture is sharp enough without, and would need half a gigabyte with it.
                drawn.samples = size.x * size.y > 6e6 ? 0 : 4;
                drawn.dispose();
                [drawn, inked].forEach((target) => target.setSize(size.x, size.y));
                smooth.material.uniforms.resolution.value.set(1 / size.x, 1 / size.y);
            }
            Object.assign(uniforms.near, { value: camera.near });
            Object.assign(uniforms.far, { value: camera.far });
            uniforms.flatView.value = Boolean(camera.isOrthographicCamera);
            uniforms.scale.value = size.x / width;
            // Metres to a pixel of the page, at a distance of one metre where things get smaller with it.
            uniforms.grain.value = 2 * uniforms.scale.value / (camera.projectionMatrix.elements[5] * size.y);
            stroke.value = STROKE_PX * uniforms.scale.value;
            renderer.setRenderTarget(drawn);
            renderer.render(scene, camera);
            renderer.setRenderTarget(inked);
            ink.render(renderer);
            renderer.setRenderTarget(null);
            smooth.render(renderer);
        },
    };
}
