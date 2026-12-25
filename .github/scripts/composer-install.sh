#!/usr/bin/env bash
# Install the locked packages, with up to four tries.
#
# GitHub refuses an archive with HTTP 429 now and then, and Composer does not ask again. On 2026-12-25 that was
# PHPStan's in 2 of 8 jobs, and each job was lost before its first check. What has arrived stays in Composer's cache,
# so the next try fetches only the rest.
install_packages() {
    composer install --prefer-dist --no-progress --no-interaction
}

for pause_seconds in 30 60 120; do
    if install_packages; then
        exit 0
    fi
    echo "::warning::composer install failed, next try in $pause_seconds seconds"
    sleep "$pause_seconds"
done

install_packages
