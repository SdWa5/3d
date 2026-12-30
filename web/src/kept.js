/** What the browser keeps between visits. It can refuse to keep anything, and then every visit starts as the first. */
export function kept(name) {
    try {
        return JSON.parse(localStorage.getItem(name)) ?? {};
    } catch {
        return {};
    }
}

export function keep(name, values) {
    try {
        localStorage.setItem(name, JSON.stringify(values));
    } catch {
        // As above.
    }
}
