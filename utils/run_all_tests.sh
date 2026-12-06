#!/usr/bin/env bash
# Run every test and audit for HeartFailurePath, from any directory.
#
# Usage: utils/run_all_tests.sh [--skip-fuzz] [--stop-on-fail] [--help]
#   --skip-fuzz     leave out the 5,000-patient fuzz sweep (the slowest step)
#   --stop-on-fail  stop at the first failing step (default: run all, then summarize)
#
# Unlike `npm run gate`, a failing step (for example `golden`, which fails until the
# reference is refreshed after an intended output change) does not hide the later ones.
# Exit status: 0 if every step passed, 1 otherwise.

# Treat use of an unset variable as an error, so a typo cannot silently become an empty string.
# (No `set -e`: a failing test step must not end the script before the summary.)
set -u

# --- Locate the repository ---------------------------------------------------------
# The repository root is the parent of this script's directory, wherever we are called from.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$REPO_ROOT" || { echo "Cannot enter $REPO_ROOT" >&2; exit 2; }

# --- Parse command-line options ------------------------------------------------------
# Defaults: run every step, and keep going after a failure.
SKIP_FUZZ=0
STOP_ON_FAIL=0
for arg in "$@"; do
  case "$arg" in
    --skip-fuzz) SKIP_FUZZ=1 ;;
    --stop-on-fail) STOP_ON_FAIL=1 ;;
    -h|--help) sed -n '2,10p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown option: $arg (try --help)" >&2; exit 2 ;;
  esac
done

# --- Check prerequisites -------------------------------------------------------------
# Fail early (exit 2 = could not run, as opposed to 1 = a test failed) if npm is missing,
# and install the locked dependencies on a fresh checkout.
command -v npm >/dev/null 2>&1 || { echo "npm not found on PATH" >&2; exit 2; }
[ -d node_modules ] || { echo "node_modules missing: running npm ci"; npm ci || exit 2; }

# --- Define the steps ----------------------------------------------------------------
# Each entry is "display name|npm script name" (a | separates them because script names such as verify:ui contain colons). Order matches of `npm run gate` (golden first, as there)
STEPS=(
  "typecheck|typecheck"
  "golden master|golden"
  "verify (scenarios, invariants, input bounds, panel cases)|verify"
  "verify:ui (clinical UI content)|verify:ui"
  "audit:hundred (100 scenarios)|audit:hundred"
  "audit:mistakes (51 treatment errors)|audit:mistakes"
  "audit:red (adversarial probes)|audit:red"
  "audit:pricing|audit:pricing"
  "fuzz (5,000 random patients)|fuzz"
)

# --- Run the steps -------------------------------------------------------------------
# RESULTS collects one PASS/FAIL/SKIP line per step; FAILED counts failures for the exit code.
# Each step's full output is also saved in a temporary log directory so a failure can be read after the run.
LOG_DIR="$(mktemp -d "${TMPDIR:-/tmp}/hfp-tests.XXXXXX")"
RESULTS=()
FAILED_LOGS=()
FAILED=0
START_ALL=$(date +%s)

for step in "${STEPS[@]}"; do
  # Split "display name|script" at the |.
  name="${step%%|*}"
  script="${step##*|}"
  if [ "$script" = "fuzz" ] && [ "$SKIP_FUZZ" -eq 1 ]; then
    RESULTS+=("SKIP  $name")
    continue
  fi
  # Banner so each step's output is easy to find in a long log.
  echo
  echo "=================================================================="
  echo "== $name  (npm run $script)"
  echo "=================================================================="
  # Run the step, keep its exit code and time it. Output streams straight to the terminal.
  t0=$(date +%s)
  log="$LOG_DIR/${script//[:\/]/_}.log"
  npm run --silent "$script" 2>&1 | tee "$log"
  rc=${PIPESTATUS[0]}   # the exit code of npm, not of tee
  secs=$(( $(date +%s) - t0 ))
  if [ $rc -eq 0 ]; then
    RESULTS+=("PASS  $name  (${secs}s)")
  else
    RESULTS+=("FAIL  $name  (${secs}s, exit $rc)")
    FAILED_LOGS+=("$name|$log")
    FAILED=$((FAILED + 1))
    if [ "$STOP_ON_FAIL" -eq 1 ]; then break; fi
  fi
done

# --- Report --------------------------------------------------------------------------
# Repeat the result of every step in one place, then exit 0 only if nothing failed.
echo
echo "=================================================================="
echo "SUMMARY ($(( $(date +%s) - START_ALL ))s)"
echo "=================================================================="
printf '%s\n' "${RESULTS[@]}"
# For each failed step, show the first lines that say what failed (the test harnesses print [FAIL] lines) and where the full log is.
for item in "${FAILED_LOGS[@]+"${FAILED_LOGS[@]}"}"; do
  echo
  echo "--- ${item%%|*}: first failures (full log: ${item##*|})"
  { grep -E '^\[FAIL\]|MISMATCH|Error|error TS' "${item##*|}" | head -8 | cut -c1-300; } || true
done
echo
if [ "$FAILED" -eq 0 ]; then
  echo "All steps passed."
  exit 0
fi
echo "$FAILED step(s) failed."
exit 1
