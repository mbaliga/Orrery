#!/usr/bin/env bash
# The whole gate, from web/: the pure tests in node, then the page in a real browser. Needs playwright on NODE_PATH.
# Prints one line a test; the log of a failing one in full. A page error counts as a failure even where a test does not check.
cd "$(dirname "$0")/.." && mkdir -p shots
bad=0
run() { local dir=$1 t=$2 out; out=$(cd "$dir" && timeout 600 node "$t" 2>&1); local code=$?
  if [ $code -ne 0 ] || grep -Eq "FAIL|PAGEERROR|TypeError|ReferenceError" <<<"$out"; then echo "✗ $t"; echo "$out" | sed 's/^/    /' | tail -80; bad=$((bad+1)); else echo "✓ $t ($(grep -c '^ok' <<<"$out") checks)"; fi; }
for t in wsfilestest synctest wsloadtest usagetest providertest bridgetest concentrationtest homescreentest; do run scan "$t.js"; done
[ "$1" = "node" ] || for t in homet owntest repotest workspacetest btest rtest deskt mtest xtest stest kanbantest usagetest-browser dtest gtest glost; do run tests "$t.js"; done
[ $bad -eq 0 ] && echo "all green" || { echo "$bad failing"; exit 1; }
