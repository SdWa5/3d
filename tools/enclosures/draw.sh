#!/usr/bin/env bash
# Draws the enclosures cut open, every type and every speaker or only the ones named:
#
#     tools/enclosures/draw.sh [--quick] [NAME…]
#
# section.py draws the cut and cutaway.py renders the box cut open in 3D, in Blender. A type of `types/` gets them as
# `<type>.svg` and `<type>-cutaway.webp` in docs/enclosures/, a speaker of `cabinets/` as `section.svg` and
# `cutaway.webp` on its page. `enclosure-types.webp` shows all types, and `<type>-range.svg` and `enclosure-ranges.svg`
# are the graphs of their level that ranges.py draws. crossover.py and circuit.py draw `crossover.svg` and `circuit.svg`
# for the page of the 2×12″ top.
# Every picture also comes on a light ground, as `<name>-light`.
# With --quick the renders are small and coarse and stay in build/enclosures/render/.
#
# A name may also be the path of a data file that lies elsewhere, because somebody else's plans hold its sizes. Its cut
# becomes `section.webp`, which does not state them as an SVG does.
#
# It needs the packages of requirements.txt, ImageMagick and jq, and Blender in the ddev container. PYTHON and BLENDER
# name others.
set -euo pipefail

quick=()
if [ "${1:-}" = --quick ]; then
    quick=(--quick)
    shift
fi

names=()
for name in "$@"; do
    if [ -f "$name" ]; then
        name="$(realpath "$name")"
    fi
    names+=("$name")
done

cd "$(dirname "$0")/../.."
tool=tools/enclosures
page=docs/enclosures
work=build/enclosures
python="${PYTHON:-$tool/.venv/bin/python}"
read -r -a blender <<< "${BLENDER:-ddev exec blender}"
webp=(-quality 95 -define webp:method=6)

if [ ${#names[@]} -eq 0 ]; then
    mapfile -t names < <(basename --suffix=.json "$tool"/{types,cabinets}/*.json)
fi

"$python" "$tool/shapes.py" "$work/cuts" "${names[@]}"

for name in "${names[@]}"; do
    "${blender[@]}" -b --factory-startup --python-exit-code 1 --python "$tool/cutaway.py" \
        -- "$work/cuts/$(basename "$name" .json).json" "$work/render" "${quick[@]}"
done

if [ ${#quick[@]} -gt 0 ]; then
    exit 0
fi

"$python" "$tool/section.py" "$work/section" "${names[@]}"

for name in "${names[@]}"; do
    cut="$(basename "$name" .json)"
    speaker="$(jq --raw-output '.page // empty' "$work/cuts/$cut.json")"
    for suffix in '' -light; do
        section="$page/$cut$suffix"
        cutaway="$page/$cut-cutaway$suffix"
        if [ -n "$speaker" ]; then
            section="$speaker/section$suffix"
            cutaway="$speaker/cutaway$suffix"
        fi

        convert "$work/render/$cut$suffix.png" "${webp[@]}" "$cutaway.webp"
        if [ -f "$name" ]; then
            convert -density 192 "$work/section/$cut$suffix.svg" "${webp[@]}" "$section.webp"
        else
            cp "$work/section/$cut$suffix.svg" "$section.svg"
        fi
    done
done

"$python" "$tool/overview.py" "$page"
"$python" "$tool/ranges.py" "$page"
"$python" "$tool/crossover.py" published/self-built-top-2x12
"$python" "$tool/circuit.py" published/self-built-top-2x12
