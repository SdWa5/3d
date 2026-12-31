/** Builds the page into build/site/public: two bundles, PHP with the project's classes and specs, models and scenes. */
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { build } from 'esbuild';

const web = import.meta.dirname;
const root = dirname(web);
const site = join(root, 'build/site/public');
const engine = join(root, 'build/php');
const packages = join(web, 'node_modules');
const PROJECT = 'https://github.com/SdWa5/3d';

const LICENCES = `Speaker Simulator 5, the 3D builder of SdWa5

The page's own code is by Musikverein Schmeiß die Wand an 5 (SdWa5), under the MIT licence.
Specs, scenes and models are by the same, under CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/
The icon and the logo are the association's marks and are not licensed.
Source and build scripts, also of PHP: {source}

The licence texts follow, those of PHP and its parts last.
`;

/** Pack .php and .yaml files under paths that the browser runtime reads. */
async function packed(folder, target) {
    const names = (await readdir(folder, { recursive: true })).filter((name) => /\.(php|yaml)$/.test(name));
    const texts = await Promise.all(names.map((name) => readFile(join(folder, name), 'utf8')));

    return Object.fromEntries(names.map((name, index) => [`${target}/${name}`, texts[index]]));
}

/** Name, version and licence text of a package that ships with the page. */
async function notice(folder, manifest) {
    const [data, licence] = await Promise.all([manifest, 'LICENSE'].map((name) => readFile(join(folder, name), 'utf8')));
    const { name, version = '' } = JSON.parse(data);

    return `\n${'='.repeat(80)}\n${name} ${version}\n\n${licence}`;
}

await rm(site, { recursive: true, force: true });
await mkdir(join(site, 'php'), { recursive: true });

const { metafile } = await build({
    entryPoints: ['page', 'worker'].map((name) => join(web, `src/${name}.js`)),
    outdir: site,
    bundle: true,
    minify: true,
    format: 'esm',
    target: 'es2022',
    external: ['/php/*'],
    define: { ENGINE_BYTES: String((await stat(join(engine, 'php.wasm'))).size) },
    metafile: true,
});

const sha = process.env.GITHUB_SHA;
const facts = {
    version: JSON.parse(await readFile(join(root, 'composer.json'), 'utf8')).version,
    day: new Date().toISOString().slice(0, 10),
    source: sha ? `${PROJECT}/tree/${sha}` : PROJECT,
    commit: sha ? sha.slice(0, 8) : 'a local working tree',
};
const page = await readFile(join(web, 'index.html'), 'utf8');
await writeFile(join(site, 'index.html'), page.replace(/\{(\w+)\}/g, (_, name) => facts[name]));
for (const name of ['style.css', 'favicon.ico', 'logo.webp']) {
    await cp(join(web, name), join(site, name));
}

// With its licences and its key, which is how the next build knows whether it can take PHP from the published page.
await cp(engine, join(site, 'php'), { recursive: true });
const specs = await packed(join(root, 'specs'), '/app/specs');
await writeFile(join(site, 'php/files.json'), JSON.stringify({
    '/app/run.php': await readFile(join(web, 'run.php'), 'utf8'),
    ...await packed(join(root, 'src'), '/app/src'),
    ...specs,
    ...await packed(join(root, 'vendor/symfony/yaml'), '/app/yaml'),
}));

// A spec file is named after its id, and so is its model. A missing model stops the build here.
await mkdir(join(site, 'models'));
for (const id of Object.keys(specs).map((path) => basename(path, '.yaml'))) {
    await cp(join(root, `build/glb/${id}.glb`), join(site, `models/${id}.glb`));
}

await cp(join(root, 'scenes'), join(site, 'scenes'), {
    recursive: true,
    filter: (path) => !basename(path).startsWith('.'),
});
const scenes = (await readdir(join(root, 'scenes'), { recursive: true })).filter((name) => name.endsWith('.yaml'));
await writeFile(join(site, 'scenes.json'), JSON.stringify(scenes.map((name) => name.slice(0, -'.yaml'.length)).sort()));
await cp(join(root, 'build/answers'), join(site, 'answers'), { recursive: true });

// What esbuild took in, plus the YAML library, which PHP loads.
const bundled = Object.keys(metafile.inputs)
    .map((name) => name.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1])
    .filter((name) => name !== undefined);
const notices = await Promise.all([...new Set(bundled)].sort().map((name) => notice(join(packages, name), 'package.json')));
notices.push(await notice(join(root, 'vendor/symfony/yaml'), 'composer.json'));
await writeFile(join(site, 'licences.txt'), [
    LICENCES.replace('{source}', sha ? facts.source : 'local working tree'),
    await readFile(join(root, 'LICENSE'), 'utf8'),
    ...notices,
    await readFile(join(engine, 'licences.txt'), 'utf8'),
].join('\n'));

console.log(`${Object.keys(specs).length} models, ${scenes.length} scenes, ${notices.length} package notices`);
