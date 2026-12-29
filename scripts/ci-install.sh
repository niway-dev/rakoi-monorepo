#!/usr/bin/env bash
# Installs dependencies in CI, retrying when a download stalls or fails.
#
# On the self-hosted runner `bun install` sometimes hangs on an idle npm
# connection, or ends with "Failed to install 1 package". Bun keeps what it
# already downloaded, so a retry only fetches the rest.
set -uo pipefail

limit="${CI_INSTALL_TIMEOUT:-180}"

for attempt in 1 2 3; do
  timeout --kill-after=10 "$limit" bun install --frozen-lockfile && exit 0
  echo "::warning::bun install failed or took over ${limit}s (attempt $attempt of 3)"
done

exit 1
