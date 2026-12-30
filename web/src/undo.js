/** Takes a change of a wall back, and leaves alone what others in the lobby have done since. */

const byId = (rows) => new Map(rows.map((row) => [row.id, row]));
const same = (one, other) => JSON.stringify(one) === JSON.stringify(other);

/**
 * @param {object[]} now the rows of the wall as they are
 * @param {object[]} before the rows before the change
 * @param {object[]} after the rows after it
 * @returns {object[]} the wall without the change, each row after the one it stands on
 * @throws {Error} when something would stand on what is gone since
 */
export function undone(now, before, after) {
    const [present, former, made] = [now, before, after].map(byId);
    const rows = [...new Set([...before, ...now].map(({ id }) => id))]
        .map((id) => (same(former.get(id), made.get(id)) || !same(present.get(id), made.get(id)) ? present : former).get(id))
        .filter(Boolean);
    const ordered = new Set();
    const known = byId(rows);
    const put = (row) => {
        if (ordered.has(row)) {
            return;
        }
        if (row.on !== undefined) {
            if (!known.has(row.on)) {
                throw new Error('That cannot be undone, because somebody has removed what it stood on');
            }
            put(known.get(row.on));
        }
        ordered.add(row);
    };
    rows.forEach(put);

    return [...ordered];
}
