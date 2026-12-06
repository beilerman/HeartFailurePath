#!/usr/bin/env bash
# Run one JSON input file through the HeartFailurePath engine and print the result.
#
# Usage: utils/run_usecase.sh --usecase=<filename> [--full] [--trials=N] [--help]
#   --usecase=<file>  the JSON input file (format: docs/batch/README.md). The name may be:
#                       - a path (absolute, or relative to where you ran the command),
#                       - a path relative to the repository root, or
#                       - just a file name, looked up in docs/batch/samples and then docs/batch
#                     ".json" may be left off.  Example: --usecase=sulfa-allergy
#   --full            print the whole engine output as JSON (default: option count, each
#                     option's changes, and the alerts)
#   --trials=N        instead of the result, call the engine N times on this input in one process
#                     and report the average, median, 95th percentile, fastest and slowest call
#                     time and the calls per second (one untimed warm-up call comes first). Each
#                     call decodes the JSON and runs the whole engine; nothing is cached.
#   --help            show this text
#
# Can be called from any directory. Exit status: 0 = the engine accepted the input (a clinical
# safety stop is still 0), 1 = the engine rejected the input (bad JSON, a missing or mistyped
# field, or a value Step 0 refuses: the INPUT ERROR alerts are printed), 2 = the file could not
# be found or read, or the command line was wrong.

set -u

# --- Locate the repository ---------------------------------------------------------
# The repository root is the parent of this script's directory, wherever we are called from.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
CALLER_DIR="$PWD"   # remembered so a relative --usecase path means "relative to where you are"

# --- Parse command-line options ------------------------------------------------------
USECASE=""
FULL=""
TRIALS=""; TRIALS_GIVEN=0
for arg in "$@"; do
  case "$arg" in
    --usecase=*) USECASE="${arg#--usecase=}" ;;
    --full) FULL="--full" ;;
    --trials=*) TRIALS="${arg#--trials=}"; TRIALS_GIVEN=1 ;;
    -h|--help) sed -n '2,21p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown option: $arg (try --help)" >&2; exit 2 ;;
  esac
done
if [ -z "$USECASE" ]; then
  echo "Missing --usecase=<filename> (try --help)" >&2
  exit 2
fi

# --trials must be a whole number of 1 or more (checked here so a typo fails before anything starts)
if [ "$TRIALS_GIVEN" -eq 1 ] && ! [[ "$TRIALS" =~ ^[1-9][0-9]*$ ]]; then
  echo "--trials must be a whole number of 1 or more (got '$TRIALS')" >&2
  exit 2
fi

# --- Find the input file -------------------------------------------------------------
# Try the name as given (from where you are, then from the repository root), then the sample
# folders; each with and without ".json".
FILE=""
for dir in "$CALLER_DIR" "$REPO_ROOT" "$REPO_ROOT/docs/batch/samples" "$REPO_ROOT/docs/batch"; do
  for name in "$USECASE" "$USECASE.json"; do
    case "$name" in /*) candidate="$name" ;; *) candidate="$dir/$name" ;; esac
    if [ -f "$candidate" ]; then FILE="$candidate"; break 2; fi
  done
done
if [ -z "$FILE" ]; then
  echo "Cannot find a use case file named '$USECASE'." >&2
  echo "Looked in: $CALLER_DIR, $REPO_ROOT, docs/batch/samples, docs/batch" >&2
  echo "Available samples:" >&2
  ls "$REPO_ROOT/docs/batch/samples" "$REPO_ROOT/docs/batch" 2>/dev/null | grep '\.json$' | sed 's/^/  /' >&2
  exit 2
fi

# --- Run the engine ------------------------------------------------------------------
# Run from the repository root so node_modules and the TypeScript paths resolve.
command -v npx >/dev/null 2>&1 || { echo "npx not found on PATH" >&2; exit 2; }
cd "$REPO_ROOT" || { echo "Cannot enter $REPO_ROOT" >&2; exit 2; }
[ -d node_modules ] || { echo "node_modules missing: run npm ci first" >&2; exit 2; }
# $FULL is intentionally unquoted so that it vanishes when empty; --trials is passed only when asked for
TRIALS_ARG=""
[ -n "$TRIALS" ] && TRIALS_ARG="--trials=$TRIALS"
npx tsx scripts/runJsonInput.ts "$FILE" $FULL $TRIALS_ARG
