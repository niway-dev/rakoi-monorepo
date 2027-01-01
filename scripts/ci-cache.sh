#!/usr/bin/env bash
# Reuses Bun and node_modules between CI jobs on the self-hosted runner.
#
#   ci-cache.sh bun      puts the cached Bun where oven-sh/setup-bun looks for it
#   ci-cache.sh restore  unpacks node_modules; fails when there is no archive for these dependencies
#   ci-cache.sh save     archives node_modules and Bun after a clean install
#
# RelayRunner keeps ~/.cache between jobs, and only jobs from the default branch can change it:
# what a pull request writes there is deleted with its VM. On any other runner the folder starts
# empty, so `bun` does nothing and `restore` fails, and the job downloads as usual.
#
# node_modules travels as one archive because that folder is shared with the VM: reading Bun's own
# cache from it, thousands of small files, is slower than downloading the packages again.
set -euo pipefail
shopt -s inherit_errexit # a failure while computing the key must not produce a shorter key

cd "$(dirname "$0")/.."
cache="$HOME/.cache/ci"
platform="$(uname -s)-$(uname -m)"
bun_version="$(sed -n 's/.*"packageManager": *"bun@\([^"]*\)".*/\1/p' package.json)"
if [ -z "$bun_version" ]; then
  echo "package.json has no packageManager with a Bun version" >&2
  exit 2
fi
cached_bun="$cache/bun-$bun_version-$platform"

# Everything that decides what an install produces. The manifests are part of it, so a pull request
# that changes one without updating bun.lock still reaches `bun install --frozen-lockfile` and
# fails there. Their paths count, because moving a package moves its node_modules. Their version is
# left out: a release changes it and nothing else.
archive_path() {
  local key
  key="$(
    {
      echo "$bun_version $platform"
      cat bun.lock
      if [ -f bunfig.toml ]; then cat bunfig.toml; fi
      git ls-files -z -- ':(glob)**/package.json' | xargs -0 jq -cS '[input_filename, del(.version)]'
    } | sha256sum | cut -c1-16
  )"
  echo "$cache/node-modules-$key.tar.zst"
}

remove_node_modules() {
  find . -name node_modules -type d -prune -exec rm -rf {} +
}

keep_newest_two() {
  find "$cache" -name "$1" -printf '%T@ %p\n' |
    sort -rn | tail -n +3 | cut -d' ' -f2- | xargs -r rm -f
}

case "${1:-}" in
  bun)
    # Checked before it takes its place: setup-bun fails on a Bun that does not run.
    candidate="$HOME/.bun/bin/bun.cached"
    mkdir -p "$HOME/.bun/bin"
    if cp "$cached_bun" "$candidate" 2>/dev/null &&
      chmod +x "$candidate" &&
      [ "$("$candidate" --version 2>/dev/null)" = "$bun_version" ]; then
      mv "$candidate" "$HOME/.bun/bin/bun"
      echo "Reusing Bun $bun_version"
    else
      rm -f "$candidate"
      echo "No usable cached Bun $bun_version"
    fi
    ;;
  restore)
    archive="$(archive_path)"
    if [ ! -f "$archive" ]; then
      echo "No cached node_modules for these dependencies"
      exit 1
    fi
    if ! tar --zstd -xf "$archive"; then
      echo "::warning::could not unpack $(basename "$archive"); installing instead"
      remove_node_modules
      exit 1
    fi
    echo "Reusing $(basename "$archive")"
    ;;
  save)
    if [ "${RUNNER_ENVIRONMENT:-}" = github-hosted ]; then
      echo "::warning::this job ran on a GitHub-hosted runner, so the self-hosted one keeps its old copies; run the workflow again"
    fi
    if [ "$(bun --version)" != "$bun_version" ]; then
      echo "Bun $(bun --version) is installed, but package.json asks for $bun_version" >&2
      exit 1
    fi
    archive="$(archive_path)"
    mkdir -p "$cache"
    rm -f "$cache"/*.partial
    # Written under another name first, so a job never unpacks half an archive.
    find . -name node_modules -type d -prune -print0 |
      tar --null -T - --zstd -cf "$archive.partial"
    mv "$archive.partial" "$archive"
    cp "$(command -v bun)" "$cached_bun.partial"
    mv "$cached_bun.partial" "$cached_bun"
    # The previous files stay for jobs that are still reading them.
    keep_newest_two 'node-modules-*.tar.zst'
    keep_newest_two 'bun-*'
    ls -lh "$cache"
    ;;
  *)
    echo "usage: $0 bun|restore|save" >&2
    exit 2
    ;;
esac
