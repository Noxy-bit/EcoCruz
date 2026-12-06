#!/usr/bin/env bash
# =============================================================================
# EcoCruz — stop everything started by start-live-demo.sh
# =============================================================================
# Useful when the demo terminal was closed or killed with SIGKILL, so the
# INT/TERM trap never ran and node/cloudflared kept the ports busy.
#
#   ./stop-live-demo.sh
# =============================================================================

set -Eeuo pipefail
IFS=$'\n\t'

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
RUNTIME_DIR="${RUNTIME_DIR:-$SCRIPT_DIR/.runtime}"
PIDS_FILE="$RUNTIME_DIR/pids"

if [[ -t 1 ]]; then
  C_RESET=$'\033[0m'; C_GREEN=$'\033[32m'; C_YELLOW=$'\033[33m'; C_RED=$'\033[31m'
else
  C_RESET=''; C_GREEN=''; C_YELLOW=''; C_RED=''
fi

ok()   { printf '%s\n' "${C_GREEN}OK${C_RESET} $*"; }
warn() { printf '%s\n' "${C_YELLOW}WARN${C_RESET} $*"; }

if [[ ! -f "$PIDS_FILE" ]]; then
  warn "No state file at $PIDS_FILE — nothing to stop."
  exit 0
fi

PIDS=()
while IFS= read -r line; do
  [[ "$line" =~ =([0-9]+)$ ]] || continue
  PIDS+=("${BASH_REMATCH[1]}")
done < "$PIDS_FILE"

# Also pick up per-tunnel pid files (survive a retry).
for f in "$RUNTIME_DIR"/tunnel-*.pid; do
  [[ -f "$f" ]] || continue
  pid="$(head -1 "$f" | tr -dc '0-9')"
  [[ -n "$pid" ]] && PIDS+=("$pid")
done

if (( ${#PIDS[@]} == 0 )); then
  warn "State file has no PIDs."
  rm -f "$PIDS_FILE"
  exit 0
fi

for pid in "${PIDS[@]}"; do
  kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
done
sleep 2
for pid in "${PIDS[@]}"; do
  kill -KILL -- "-$pid" 2>/dev/null || true
done

rm -f "$PIDS_FILE" "$RUNTIME_DIR"/tunnel-*.pid
ok "Stopped ${#PIDS[@]} process group(s)."
