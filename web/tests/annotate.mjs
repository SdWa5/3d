/** A reporter that writes each failed test as a note of GitHub Actions, which stands beside the commit and needs no sign-in to be read. */
import { relative } from 'node:path';

const escape = (text) => text.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
const property = (text) => escape(text).replaceAll(':', '%3A').replaceAll(',', '%2C');

export default async function* annotate(source) {
    for await (const { type, data } of source) {
        const error = data?.details?.error;
        // A file fails together with the tests in it, which have told already.
        if (type === 'test:fail' && error?.failureType !== 'subtestsFailed') {
            const file = relative(`${import.meta.dirname}/../..`, data.file ?? '');
            const reason = String(error?.cause?.stack ?? error?.message ?? 'failed').slice(0, 2000);
            yield `::error file=${property(file)},line=${data.line ?? 1},title=${property(data.name)}::${escape(reason)}\n`;
        }
    }
}
