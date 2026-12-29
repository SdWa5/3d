/** Runs the project's PHP in the background, so the page keeps reacting while a wall is solved. */

/** Hands a download on, and tells the page how much of it has arrived. The build puts the size of php.wasm here. */
function counted(response) {
    let loaded = 0;
    const count = new TransformStream({
        transform(part, passed) {
            loaded += part.byteLength;
            self.postMessage({ loaded, all: ENGINE_BYTES });
            passed.enqueue(part);
        },
    });

    return new Response(response.body.pipeThrough(count), response);
}

/** PHP with its machine code, which is most of what a first visit waits for. */
async function engine() {
    const { default: createPhp } = await import('/php/php.js');
    const response = await fetch('/php/php.wasm');
    if (!response.ok) {
        throw new Error('PHP download failed');
    }
    const code = await WebAssembly.compileStreaming(counted(response));

    return createPhp({
        // At once and not as a promise, so that a failure, such as too little memory, ends the start.
        instantiateWasm(imports, use) {
            use(new WebAssembly.Instance(code, imports));
        },
    });
}

async function start() {
    const [php, files] = await Promise.all([
        engine(),
        fetch('/php/files.json').then((response) => response.json()),
    ]);

    for (const [path, text] of Object.entries(files)) {
        php.FS.mkdirTree(path.slice(0, path.lastIndexOf('/')));
        php.FS.writeFile(path, text);
    }

    return php;
}

// Behind the page, so PHP is there when the first edit asks for it. That question also gets a failure of the start.
const started = start();
started.catch(() => {});

self.onmessage = async ({ data: request }) => {
    try {
        const php = await started;
        self.postMessage({ ready: true });
        php.FS.writeFile('/request.json', JSON.stringify(request));
        const { exitCode, stdout, stderr } = await php.runFile('/app/run.php');
        self.postMessage(exitCode === 0 ? JSON.parse(stdout) : { failed: stderr.split('\n')[0] || `PHP ended with ${exitCode}` });
    } catch (error) {
        self.postMessage({ failed: String(error) });
    }
};
