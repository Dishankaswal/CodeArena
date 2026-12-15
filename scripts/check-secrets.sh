#!/usr/bin/env bash
set -euo pipefail

if (( $# > 1 )); then
  printf 'Usage: bash scripts/check-secrets.sh [base-commit-sha]\n' >&2
  exit 64
fi

repo_root="$(git rev-parse --show-toplevel)"
cd "$repo_root"
printf 'Scanning tracked and non-ignored untracked source; .matilda/** is ignored.\n'
node scripts/check-secrets.js

base_input="${1:-${BASE_SHA:-}}"
if [[ -n "$base_input" ]]; then
  if ! base_sha="$(git rev-parse --verify --end-of-options "$base_input^{commit}")"; then
    printf 'Secret-history base is not an available commit.\n' >&2
    exit 2
  fi
  if ! git merge-base --is-ancestor "$base_sha" HEAD; then
    printf 'Secret-history base must be an ancestor of HEAD.\n' >&2
    exit 2
  fi

  # A linked worktree's .git file names the common host repository directory.
  # Mount at identical paths so Gitleaks can follow that file inside Docker.
  common_dir="$(git rev-parse --path-format=absolute --git-common-dir)"
  repository_root="${common_dir%/.git}"
  if [[ "$repository_root" == "$common_dir" || ! -d "$repository_root/.git" ]]; then
    printf 'Cannot identify the non-bare repository needed for the range scan.\n' >&2
    exit 2
  fi
  printf 'Scanning Git history in %s..HEAD with Gitleaks.\n' "$base_sha"
  docker run --rm --network none \
    -v "$repository_root:$repository_root:ro" \
    -e GIT_CONFIG_COUNT=1 \
    -e GIT_CONFIG_KEY_0=safe.directory \
    -e GIT_CONFIG_VALUE_0="$repo_root" \
    ghcr.io/gitleaks/gitleaks:v8.24.3 \
    detect --source="$repo_root" --config="$repo_root/scripts/gitleaks-ci.toml" \
    --log-opts="$base_sha..HEAD" --redact=100 --exit-code=1 --verbose
  exit 0
fi

mkdir -p "$repo_root/.matilda/tmp"
scan_dir="$(mktemp -d "$repo_root/.matilda/tmp/secret-scan.XXXXXX")"
cleanup() {
  rm -r -- "$scan_dir"
}
trap cleanup EXIT
printf 'Scanning only the HEAD source archive; other ignored files, including .matilda/**, are absent.\n'
git archive HEAD | tar -x -C "$scan_dir"
test -s "$scan_dir/package.json"
test -s "$repo_root/scripts/gitleaks-ci.toml"
cp "$repo_root/scripts/gitleaks-ci.toml" "$scan_dir/scripts/gitleaks-ci.toml"
docker run --rm --network none -v "$scan_dir:/src:ro" \
  ghcr.io/gitleaks/gitleaks:v8.24.3 \
  detect --source=/src --config=/src/scripts/gitleaks-ci.toml \
  --no-git --redact=100 --exit-code=1
