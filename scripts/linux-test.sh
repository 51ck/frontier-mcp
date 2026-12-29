#!/usr/bin/env bash
#
# Run the test suite on Linux in a throwaway container, from the working tree
# as it stands, uncommitted files included. See scripts/AGENTS.md.
#
#   scripts/linux-test.sh [--node VERSION] [--runs COUNT] [-- VITEST_ARGS...]

set -euo pipefail

node=24.15.0
runs=1
while [ $# -gt 0 ]; do
  case $1 in
    --node) node=${2:?--node needs a version}; shift 2 ;;
    --runs) runs=${2:?--runs needs a count}; shift 2 ;;
    --) shift; break ;;
    *) echo "usage: $0 [--node VERSION] [--runs COUNT] [-- VITEST_ARGS...]" >&2; exit 2 ;;
  esac
done
[[ $runs =~ ^[1-9][0-9]*$ ]] || { echo "--runs needs a positive count, not '$runs'" >&2; exit 2; }

# The selected context may point at an engine that is not running while another
# one is, so ask each in turn unless the caller named one.
context=
for candidate in ${DOCKER_CONTEXT:-$(docker context show) $(docker context ls --format '{{.Name}}')}; do
  if docker --context "$candidate" version >/dev/null 2>&1; then
    context=$candidate
    break
  fi
done
if [ -z "$context" ]; then
  echo 'No Docker context answers:' >&2
  docker context ls >&2
  exit 1
fi
echo "docker context $context, image node:$node"

cd "$(dirname "$0")/.."
name=frontier-linux-test-$$
finished=
removed() { [ "$(docker --context "$context" rm -f "$name" 2>/dev/null)" = "$name" ]; }
cleanup() {
  trap '' HUP INT TERM
  # A finished run was removed by --rm, or never made a container.
  if removed || [ -n "$finished" ]; then return; fi
  # Interrupted before the container exists. The engine finishes a creation
  # whose client is gone, and --rm never removes a container that did not
  # start, so stop the client and keep looking for a while.
  set +u # $! is unset when the interrupt came before the client started
  kill $! 2>/dev/null || true
  wait $! 2>/dev/null || true
  for _ in {1..30}; do
    if removed; then return; fi
    sleep 0.1
  done
}
trap cleanup EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM

# A copy, not a bind mount: a mount shares the host's filesystem and its
# node_modules, and its events are not inotify's own. macOS xattrs would
# arrive as stray `._*` files. The `node` user, because root ignores the
# permissions the EACCES tests set.
git ls-files -z --cached --others --exclude-standard |
  while IFS= read -r -d '' file; do
    if [ -e "$file" ] || [ -L "$file" ]; then printf '%s\0' "$file"; fi
  done |
  COPYFILE_DISABLE=1 tar --no-xattrs --null -T - -cf - |
  docker --context "$context" run --rm --init -i --pull always --quiet --name "$name" \
    --user node -e RUNS="$runs" -e NO_COLOR=1 -e COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    "node:$node" bash -c '
      set -euo pipefail
      mkdir -p ~/repo ~/bin && cd ~/repo && tar -xf -
      export PATH=~/bin:$PATH
      corepack enable --install-directory ~/bin pnpm
      corepack prepare pnpm@10 --activate >/dev/null
      pnpm install --frozen-lockfile >/tmp/install.log 2>&1 || { cat /tmp/install.log; exit 1; }
      echo "node $(node --version), pnpm $(pnpm --version), $(uname -sm), $(nproc) CPUs"
      failed=0
      for run in $(seq "$RUNS"); do
        if pnpm exec vitest run "$@" >/tmp/run.log 2>&1 </dev/null; then
          echo "run $run ok: $(grep -E "^ +Tests " /tmp/run.log | xargs)"
        else
          failed=$((failed + 1))
          echo "run $run FAILED"
          cat /tmp/run.log
        fi
      done
      echo "failed $failed of $RUNS"
      [ "$failed" -eq 0 ]
    ' bash "$@" &
# In the background, because bash holds a trap until a foreground command ends,
# and Ctrl-C does not end this one: the container's shell outlives a SIGINT.
status=0
wait $! || status=$?
finished=1
exit "$status"
