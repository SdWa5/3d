#!/usr/bin/env bash
# Puts PHP as WebAssembly into build/php/, with the licences of everything that is compiled into it.
#
# The branch `web` keeps the files of the last build with the checksum of this script. While the script stays the same,
# they are taken from there. Otherwise PHP is compiled, which needs Docker and takes some minutes.
set -euo pipefail

php=8.6.1
php_commit=0d720c4cbf659b2b50c996c7d0557752ff376815
# https://github.com/lyrixx/php-wasm-builder, release 1.0.1
builder_commit=501310f805aa505c140ef957865da58c80ccceb6
emscripten=6.0.13

cd "$(dirname "$0")/.."
key=$(sha256sum web/engine.sh)
target=build/php
mkdir -p "$target"

if git fetch --quiet origin web && [[ "$(git show FETCH_HEAD:public/php/key.txt)" == "$key" ]]; then
    for file in php.js php.wasm licences.txt key.txt; do
        git show "FETCH_HEAD:public/php/$file" > "$target/$file"
    done
    echo "PHP $php comes from the branch web"
    exit 0
fi

echo "PHP $php is being compiled"
work=$(mktemp --directory)
trap 'rm -rf -- "$work"' EXIT
git init --quiet "$work/builder"
git -C "$work/builder" fetch --quiet --depth 1 https://github.com/lyrixx/php-wasm-builder "$builder_commit"
git -C "$work/builder" checkout --quiet FETCH_HEAD

# The builder compares the commit of the PHP versions it knows, and only warns about any other.
line="    $php)  commit=$php_commit ;;"
sed --in-place "s/^    \*)      commit= ;;\$/$line\n&/" "$work/builder/docker/Dockerfile"
if ! grep --quiet --line-regexp --fixed-strings "$line" "$work/builder/docker/Dockerfile"; then
    echo "The builder has another list of PHP versions, so the commit of PHP $php would not be compared" >&2
    exit 1
fi

(
    cd "$work/builder"
    docker buildx bake --progress plain \
        --allow "fs.write=$work" \
        --set "default.args.EMSDK_VERSION=$emscripten" \
        --set "default.args.PHP_VERSION=$php" \
        --set 'default.args.EXTENSIONS=ctype' \
        --set 'default.args.TARGETS=web' \
        --set 'default.args.MEMORY=256mb' \
        --set "default.output=type=local,dest=$work/php" \
        --set 'default.tags='
)

# Licence files, and source files that start with their notice, up to the line that ends it.
php_source=php/php-src/$php_commit
for path in \
    "$php_source"/{LICENSE,README.REDIST.BINS,Zend/zend_strtod.c,main/php_glob.c,ext/date/lib/LICENSE.rst} \
    "$php_source"/ext/{lexbor/NOTICE,lexbor/LICENSE,uri/uriparser/COPYING.BSD-3-Clause} \
    "$php_source"/ext/{pcre/pcre2lib/pcre2_compile.c,hash/xxhash/xxhash.h} \
    "$php_source"/ext/standard/libavifinfo/{LICENSE,PATENTS} \
    "lyrixx/php-wasm-builder/$builder_commit/LICENSE" \
    "emscripten-core/emscripten/$emscripten"/{LICENSE,system/lib/libc/musl/COPYRIGHT,third_party/mini-lz4.js}; do
    address=https://raw.githubusercontent.com/$path
    printf '\n%s\n%s\n\n' "$(printf '=%.0s' {1..80})" "$address"
    curl --fail --silent --show-error --retry 3 --max-time 60 "$address" | sed --quiet '1,/^ *\*\/$/p'
done > "$work/licences.txt"

install --mode 644 "$work/php/php-web.mjs" "$target/php.js"
install --mode 644 "$work/php/php-web.wasm" "$target/php.wasm"
install --mode 644 "$work/licences.txt" "$target/licences.txt"
echo "$key" > "$target/key.txt"
