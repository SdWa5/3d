#!/usr/bin/env bash
# Draws the pictures of docs/enclosures/README.md, of every type or only of the ones named:
#
#     tools/enclosures/draw.sh [--quick] [TYPE…]
#
# A type becomes `<type>.svg`, the cut that section.py draws, `<type>-cutaway.webp`, the box cut open in 3D that
# cutaway.py renders in Blender, and `<type>-range.svg`, the graph of its level that ranges.py draws.
# `enclosure-types.webp` and `enclosure-ranges.svg` show all of them. Every picture also comes on a light ground, as
# `<name>-light`. With --quick the renders are small and coarse and stay in build/enclosures/render/.
#
# It needs the packages of requirements.txt and ImageMagick, and Blender in the ddev container. PYTHON and BLENDER name
# others.
set -euo pipefail
cd "$(dirname "$0")/../.."

tool=tools/enclosures
page=docs/enclosures
work=build/enclosures
python="${PYTHON:-$tool/.venv/bin/python}"
read -r -a blender <<< "${BLENDER:-ddev exec blender}"

quick=()
if [ "${1:-}" = --quick ]; then
    quick=(--quick)
    shift
fi

types=("$@")
if [ ${#types[@]} -eq 0 ]; then
    mapfile -t types < <(basename --suffix=.json "$tool"/types/*.json)
fi

"$python" "$tool/shapes.py" "$work/cuts" "${types[@]}"

for type in "${types[@]}"; do
    "${blender[@]}" -b --factory-startup --python-exit-code 1 --python "$tool/cutaway.py" \
        -- "$work/cuts/$type.json" "$work/render" "${quick[@]}"
done

if [ ${#quick[@]} -gt 0 ]; then
    exit 0
fi

"$python" "$tool/section.py" "$page" "${types[@]}"

for type in "${types[@]}"; do
    for suffix in '' -light; do
        convert "$work/render/$type$suffix.png" \
            -quality 95 \
            -define webp:method=6 \
            "$page/$type-cutaway$suffix.webp"
    done
done

"$python" "$tool/overview.py" "$page"
"$python" "$tool/ranges.py" "$page"
