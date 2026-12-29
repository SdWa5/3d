/** Asks the PHP worker, one question after the other. */
let worker = null;
let waiting = null;
let last = Promise.resolve();

function retire() {
    worker?.terminate();
    worker = null;
}

function launch() {
    const fresh = new Worker('/worker.js', { type: 'module' });
    fresh.onmessage = ({ data }) => {
        if (worker !== fresh || !waiting) {
            return;
        }
        if (data.ready || data.loaded !== undefined) {
            waiting.progress(data.loaded, data.all);
        } else {
            settle(data);
        }
    };
    fresh.onerror = (event) => {
        if (worker === fresh) {
            settle({ failed: event.message || 'PHP did not start' });
        }
    };

    return fresh;
}

/** Starts PHP before anybody asks it something. */
export function warm() {
    worker ??= launch();
}

function settle(answer) {
    const question = waiting;
    waiting = null;

    if (answer.failed !== undefined) {
        retire();
    }
    if (question) {
        const problem = answer.failed ?? answer.refused;
        problem === undefined ? question.resolve(answer) : question.reject(new Error(problem || 'PHP stopped'));
    }
}

/**
 * Builds each question after the answer to the one before it has been used.
 *
 * @param {AbortSignal} signal ends this one at once, also while it waits for its turn or for something outside PHP
 */
export function ask(request, use, progress, signal) {
    const before = last;
    let abort;
    const ended = new Promise((_, reject) => {
        abort = () => {
            reject(signal.reason);
            // PHP does not stop halfway, so its worker goes.
            if (waiting?.signal === signal) {
                settle({ failed: signal.reason.message });
            }
        };
        signal.addEventListener('abort', abort, { once: true });
    });
    const mine = Promise.race([ended, before.then(async () => {
        signal.throwIfAborted();
        const question = await request(signal);
        signal.throwIfAborted();
        // A wall that is solved already comes in the place of a question.
        const answer = question.action === undefined ? question : await new Promise((resolve, reject) => {
            worker ??= launch();
            waiting = { resolve, reject, progress, signal };
            try {
                worker.postMessage(question);
            } catch (error) {
                settle({ failed: String(error) });
            }
        });
        signal.throwIfAborted();
        await use(answer, signal);
    })]).finally(() => signal.removeEventListener('abort', abort));
    // One that is ended before its turn does not let the next one past those before it.
    last = Promise.allSettled([before, mine]).then(() => {});

    return mine;
}
