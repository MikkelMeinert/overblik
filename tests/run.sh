#!/bin/sh
# All suites. The ones from before 26 Dec test the full app, so they run with tests/_full.js; test_calm.js tests the default.
cd "$(dirname "$0")/.." || exit 1
fail=0
for t in tests/test_*.js; do
  if [ "$t" = tests/test_calm.js ]; then pre=""; else pre="-r ./tests/_full.js"; fi
  if out=$(node $pre "$t" 2>&1); then echo "ok    $t: $(echo "$out" | tail -1)"; else echo "FAIL  $t"; echo "$out" | grep -A3 FAIL; fail=1; fi
done
exit $fail
