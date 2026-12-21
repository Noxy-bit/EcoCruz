#!/usr/bin/env bash
# =============================================================================
# EcoCruz — instant HTTPS live demo (backend + frontend + Cloudflare tunnels)
# =============================================================================
#   ./start-live-demo.sh                Backend + frontend + 2 quick tunnels
#   ./start-live-demo.sh --no-tunnel    Local only (localhost URLs)
#   ./start-live-demo.sh --rebuild      Force a fresh NestJS build
#   ./start-live-demo.sh --patch-config Point frontend/config.js at the tunnel
#   ./start-live-demo.sh --help
#
# Ports: backend 3001, frontend 8080 (override with BACKEND_PORT/FRONTEND_PORT).
# Logs : infra/logs/backend.log, infra/logs/frontend.log, infra/logs/tunnel-*.log
# State: infra/.runtime/pids (used by stop-live-demo.sh)
#
# Ctrl+C stops every process started here.
# =============================================================================

set -Eeuo pipefail
IFS=$'\n\t'

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
ECO_ROOT="${ECO_ROOT:-$(cd -- "$SCRIPT_DIR/.." && pwd -P)}"
BACKEND_DIR="${BACKEND_DIR:-$ECO_ROOT/backend-v2}"
FRONTEND_DIR="${FRONTEND_DIR:-$ECO_ROOT/frontend}"
LOG_DIR="${LOG_DIR:-$SCRIPT_DIR/logs}"
RUNTIME_DIR="${RUNTIME_DIR:-$SCRIPT_DIR/.runtime}"

BACKEND_PORT="${BACKEND_PORT:-3001}"
FRONTEND_PORT="${FRONTEND_PORT:-8080}"
HEALTH_PATH="${HEALTH_PATH:-/api/health}"
TUNNEL_PROTOCOL="${TUNNEL_PROTOCOL:-}"
CLOUDFLARED_BIN="${CLOUDFLARED_BIN:-$(command -v cloudflared || true)}"

if [[ -t 1 ]]; then
  C_RESET=$'\033[0m'; C_BOLD=$'\033[1m'; C_DIM=$'\033[2m'
  C_RED=$'\033[31m'; C_GREEN=$'\033[32m'; C_YELLOW=$'\033[33m'; C_CYAN=$'\033[36m'
  C_MAGENTA=$'\033[35m'
else
  C_RESET=''; C_BOLD=''; C_DIM=''; C_RED=''; C_GREEN=''; C_YELLOW=''; C_CYAN=''; C_MAGENTA=''
fi

info() { printf '%s\n' "${C_CYAN}::${C_RESET} $*"; }
ok()   { printf '%s\n' "${C_GREEN}OK${C_RESET} $*"; }
warn() { printf '%s\n' "${C_YELLOW}WARN${C_RESET} $*"; }
err()  { printf '%s\n' "${C_RED}ERR${C_RESET} $*"; }
die()  { err "$*"; exit 1; }
hr()   { printf '%s\n' "${C_DIM}────────────────────────────────────────────────────────────────────${C_RESET}"; }

usage() {
  cat <<'USAGE'
EcoCruz live demo

Usage:
  ./start-live-demo.sh                 Backend + frontend + 2 Cloudflare tunnels
  ./start-live-demo.sh --no-tunnel     Local only, no public URLs
  ./start-live-demo.sh --rebuild       Force nest build before starting
  ./start-live-demo.sh --patch-config  Rewrite frontend/config.js API_URL
  ./start-live-demo.sh --help

Environment:
  BACKEND_PORT=3001  FRONTEND_PORT=8080  TUNNEL_PROTOCOL=http2

Stop with Ctrl+C (or ./stop-live-demo.sh from another terminal).
USAGE
}

PATCH_CONFIG=0
NO_TUNNEL=0
REBUILD=0

for arg in "$@"; do
  case "$arg" in
    --no-tunnel)    NO_TUNNEL=1 ;;
    --rebuild)      REBUILD=1 ;;
    --patch-config) PATCH_CONFIG=1 ;;
    --help|-h)      usage; exit 0 ;;
    *)              err "Unknown option: $arg"; usage; exit 2 ;;
  esac
done

# --------------------------------------------------------------------------- #
# Process bookkeeping
# --------------------------------------------------------------------------- #

PIDS=()
NAMES=()
LOGS=()
SPAWNED_PID=""
TUNNEL_URL=""

cleanup() {
  local code=$?
  trap - INT TERM EXIT
  if (( ${#PIDS[@]} > 0 )); then
    printf '\n%s\n' "${C_YELLOW}Stopping EcoCruz demo processes...${C_RESET}"
    local pid i alive
    for pid in "${PIDS[@]}"; do
      kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
    done
    for i in 1 2 3 4 5 6 7 8; do
      alive=0
      for pid in "${PIDS[@]}"; do
        kill -0 "$pid" 2>/dev/null && alive=1
      done
      (( alive == 0 )) && break
      sleep 0.25
    done
    for pid in "${PIDS[@]}"; do
      kill -KILL -- "-$pid" 2>/dev/null || true
    done
    rm -f "$RUNTIME_DIR/pids"
    ok "All processes stopped."
  fi
  exit "$code"
}
trap cleanup INT TERM EXIT

# start a process in its own session; result in $SPAWNED_PID.
spawn() { # <cwd> <name> <logfile> <cmd...>
  local cwd="$1" name="$2" log="$3"
  shift 3
  : > "$log"
  ( cd "$cwd" && exec setsid "$@" ) >>"$log" 2>&1 </dev/null &
  SPAWNED_PID=$!
  PIDS+=("$SPAWNED_PID")
  NAMES+=("$name")
  LOGS+=("$log")
}

# drop a pid from the tracked arrays (used when a tunnel is retried).
forget_pid() {
  local target="$1" i
  local np=() nn=() nl=()
  for i in "${!PIDS[@]}"; do
    [[ "${PIDS[$i]}" == "$target" ]] && continue
    np+=("${PIDS[$i]}"); nn+=("${NAMES[$i]}"); nl+=("${LOGS[$i]}")
  done
  PIDS=("${np[@]}"); NAMES=("${nn[@]}"); LOGS=("${nl[@]}")
}

port_in_use() {
  local port="$1"
  ( exec 3<>"/dev/tcp/127.0.0.1/$port" ) 2>/dev/null && return 0
  return 1
}

wait_for_http() { # <url> <tries>
  local url="$1" tries="${2:-60}" i
  for ((i = 1; i <= tries; i++)); do
    if curl -fsS -o /dev/null --max-time 2 "$url" 2>/dev/null; then return 0; fi
    sleep 1
  done
  return 1
}

show_log_tail() { # <logfile> [lines]
  local log="$1" lines="${2:-25}"
  [[ -f "$log" ]] || return 0
  printf '%s\n' "${C_DIM}--- last ${lines} lines of $log ---${C_RESET}"
  tail -n "$lines" "$log" | sed 's/^/    /'
}

extract_tunnel_url() {
  grep -oE 'https://[a-z0-9][a-z0-9-]*\.trycloudflare\.com' "$1" 2>/dev/null | head -1 || true
}

# wait for cloudflared to print its public URL; result in $TUNNEL_URL.
find_tunnel_url() { # <log> <pid> <tries>
  local log="$1" pid="$2" tries="${3:-60}" i url
  for ((i = 1; i <= tries; i++)); do
    url="$(extract_tunnel_url "$log")"
    if [[ -n "$url" ]]; then TUNNEL_URL="$url"; return 0; fi
    kill -0 "$pid" 2>/dev/null || return 1
    sleep 1
  done
  return 1
}

start_tunnel() { # <name> <target> <log> [protocol]
  local name="$1" target="$2" log="$3" protocol="${4:-}"
  local args=(tunnel --no-autoupdate --loglevel info --url "$target")
  [[ -n "$protocol" ]] && args+=(--protocol "$protocol")
  spawn "$RUNTIME_DIR" "$name" "$log" "$CLOUDFLARED_BIN" "${args[@]}"
}

# open a quick tunnel; result in $TUNNEL_URL.
open_tunnel() { # <name> <target> <log>
  local name="$1" target="$2" log="$3" pid
  start_tunnel "$name" "$target" "$log" "$TUNNEL_PROTOCOL"
  pid="$SPAWNED_PID"
  printf '%s\n' "$pid" > "$RUNTIME_DIR/$name.pid"
  printf '%s\n' "$pid" >> "$RUNTIME_DIR/pids"

  if find_tunnel_url "$log" "$pid" 60; then return 0; fi

  # QUIC (UDP 7844) is blocked on some campus/hotel networks: retry over HTTP/2.
  if [[ -z "$TUNNEL_PROTOCOL" ]]; then
    warn "Tunnel '$name' published no URL over QUIC; retrying with --protocol http2"
    kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
    forget_pid "$pid"
    sleep 1
    start_tunnel "$name" "$target" "${log}.http2" "http2"
    pid="$SPAWNED_PID"
    printf '%s\n' "$pid" > "$RUNTIME_DIR/$name.pid"
    printf '%s\n' "$pid" >> "$RUNTIME_DIR/pids"
    if find_tunnel_url "${log}.http2" "$pid" 60; then return 0; fi
    show_log_tail "${log}.http2" 20
    return 1
  fi

  show_log_tail "$log" 20
  return 1
}

# --------------------------------------------------------------------------- #
# Preflight
# --------------------------------------------------------------------------- #

printf '\n%s\n' "${C_BOLD}EcoCruz / CambaTech 4.0 — live demo${C_RESET}"
hr

command -v node >/dev/null 2>&1 || die "node is not installed."
command -v npm  >/dev/null 2>&1 || die "npm is not installed."
command -v curl >/dev/null 2>&1 || die "curl is not installed."

[[ -d "$BACKEND_DIR" ]]  || die "Missing backend directory: $BACKEND_DIR"
[[ -d "$FRONTEND_DIR" ]] || die "Missing frontend directory: $FRONTEND_DIR (is Agy still working on it?)"
[[ -f "$FRONTEND_DIR/index.html" ]] || warn "No index.html in $FRONTEND_DIR — serving anyway."
[[ -f "$BACKEND_DIR/.env" ]] || die "Missing $BACKEND_DIR/.env — run $SCRIPT_DIR/setup-env.sh first."
[[ -f "$BACKEND_DIR/package.json" ]] || die "Missing $BACKEND_DIR/package.json"

if (( NO_TUNNEL == 0 )); then
  demo_bypass="$(node --env-file="$BACKEND_DIR/.env" -p 'process.env.DEMO_BYPASS_AUTH || ""')"
  if [[ "$demo_bypass" == true ]]; then
    [[ "${ALLOW_PUBLIC_DEMO_BYPASS:-0}" == 1 ]] ||
      die "Refusing public tunnels with DEMO_BYPASS_AUTH=true. Use --no-tunnel or disable the bypass."
    warn "PUBLIC DEMO: anonymous access is enabled with reporter permissions only. Use disposable data." >&2
    export PUBLIC_DEMO_REPORTER_ONLY=true
  else
    export DEMO_BYPASS_AUTH=false
  fi
  [[ -n "$CLOUDFLARED_BIN" ]] || die "cloudflared not found. Install it in ~/.local/bin and retry."
fi

if port_in_use "$BACKEND_PORT"; then
  die "Port $BACKEND_PORT is already in use. Stop the other process (or ./stop-live-demo.sh)."
fi
if port_in_use "$FRONTEND_PORT"; then
  die "Port $FRONTEND_PORT is already in use. Stop the other process (or ./stop-live-demo.sh)."
fi

mkdir -p "$LOG_DIR" "$RUNTIME_DIR"
: > "$RUNTIME_DIR/pids"

# --------------------------------------------------------------------------- #
# Backend
# --------------------------------------------------------------------------- #

# nest build may emit dist/main.js or dist/src/main.js depending on whether
# prisma/seed.ts is part of the TS program (it is in this repo).
resolve_backend_entry() {
  local candidate
  for candidate in "$BACKEND_DIR/dist/main.js" "$BACKEND_DIR/dist/src/main.js"; do
    if [[ -f "$candidate" ]]; then printf '%s' "$candidate"; return 0; fi
  done
  return 1
}

BACKEND_ENTRY="$(resolve_backend_entry || true)"
needs_build=0
[[ -z "$BACKEND_ENTRY" ]] && needs_build=1
(( REBUILD == 1 )) && needs_build=1
if (( needs_build == 0 )); then
  newer="$(find "$BACKEND_DIR/src" "$BACKEND_DIR/prisma" -type f -name '*.ts' \
            -newer "$BACKEND_ENTRY" -print -quit 2>/dev/null || true)"
  [[ -n "$newer" ]] && needs_build=1
fi

if (( needs_build == 1 )); then
  info "Building NestJS backend (first run or sources changed)..."
  if ! ( cd "$BACKEND_DIR" && npm run build ); then
    err "Build failed in backend-v2; review the NestJS output above."
    die "Backend build failed."
  fi
  BACKEND_ENTRY="$(resolve_backend_entry || true)"
  [[ -n "$BACKEND_ENTRY" ]] \
    || die "Build finished but no entrypoint found (dist/main.js or dist/src/main.js)."
  ok "Backend compiled: ${BACKEND_ENTRY#$BACKEND_DIR/}"
fi

info "Starting backend on http://localhost:$BACKEND_PORT"
spawn "$BACKEND_DIR" "backend" "$LOG_DIR/backend.log" node "$BACKEND_ENTRY"
BACKEND_PID="$SPAWNED_PID"
printf 'BACKEND_PID=%s\n' "$BACKEND_PID" >> "$RUNTIME_DIR/pids"

info "Waiting for http://localhost:$BACKEND_PORT$HEALTH_PATH ..."
if ! wait_for_http "http://localhost:$BACKEND_PORT$HEALTH_PATH" 90; then
  err "Backend did not answer in 90s."
  show_log_tail "$LOG_DIR/backend.log" 40
  die "Aborting."
fi
ok "Backend is up"

HEALTH_JSON="$(curl -fsS --max-time 5 "http://localhost:$BACKEND_PORT$HEALTH_PATH" 2>/dev/null || true)"
if [[ "$HEALTH_JSON" != *'"database":"connected"'* ]]; then
  warn "Backend responded but the database is NOT connected."
  warn "Run $SCRIPT_DIR/bootstrap-supabase.sh before the demo."
fi

# --------------------------------------------------------------------------- #
# Frontend
# --------------------------------------------------------------------------- #

if command -v python3 >/dev/null 2>&1; then
  info "Starting static frontend on http://localhost:$FRONTEND_PORT (python3)"
  spawn "$FRONTEND_DIR" "frontend" "$LOG_DIR/frontend.log" \
    python3 -m http.server "$FRONTEND_PORT" --bind 127.0.0.1 --directory "$FRONTEND_DIR"
else
  info "Starting static frontend on http://localhost:$FRONTEND_PORT (npx serve)"
  spawn "$FRONTEND_DIR" "frontend" "$LOG_DIR/frontend.log" \
    npx --yes serve "$FRONTEND_DIR" -l "tcp://127.0.0.1:$FRONTEND_PORT"
fi
FRONTEND_PID="$SPAWNED_PID"
printf 'FRONTEND_PID=%s\n' "$FRONTEND_PID" >> "$RUNTIME_DIR/pids"

if ! wait_for_http "http://localhost:$FRONTEND_PORT/" 30; then
  err "Frontend server did not answer in 30s."
  show_log_tail "$LOG_DIR/frontend.log" 30
  die "Aborting."
fi
ok "Frontend is up"

# --------------------------------------------------------------------------- #
# Tunnels
# --------------------------------------------------------------------------- #

BACKEND_PUBLIC="http://localhost:$BACKEND_PORT"
FRONTEND_PUBLIC="http://localhost:$FRONTEND_PORT"

if (( NO_TUNNEL == 0 )); then
  info "Opening Cloudflare Quick Tunnel for the backend..."
  if ! open_tunnel "tunnel-backend" "http://127.0.0.1:$BACKEND_PORT" "$LOG_DIR/tunnel-backend.log"; then
    die "Could not open the backend tunnel."
  fi
  BACKEND_PUBLIC="$TUNNEL_URL"
  ok "Backend tunnel: $BACKEND_PUBLIC"

  info "Opening Cloudflare Quick Tunnel for the frontend..."
  if ! open_tunnel "tunnel-frontend" "http://127.0.0.1:$FRONTEND_PORT" "$LOG_DIR/tunnel-frontend.log"; then
    die "Could not open the frontend tunnel."
  fi
  FRONTEND_PUBLIC="$TUNNEL_URL"
  ok "Frontend tunnel: $FRONTEND_PUBLIC"

  # Prove the tunnels really serve traffic. Some campus/office resolvers
  # filter *.trycloudflare.com; the tunnel still works from other networks.
  verify_public_url() { # <label> <url> <path>
    local label="$1" url="$2" path="${3:-/}" target attempt
    target="${url}${path}"
    for attempt in 1 2 3; do
      if curl -fsS -o /dev/null --max-time 6 "$target" 2>/dev/null; then
        ok "$label reachable from this machine"
        return 0
      fi
      # Public DNS bypass: proves the tunnel works even when the local
      # resolver filters *.trycloudflare.com (common on campus networks).
      if curl -fsS -o /dev/null --max-time 8 --doh-url https://1.1.1.1/dns-query \
           "$target" 2>/dev/null; then
        warn "$label works, but THIS network blocks *.trycloudflare.com DNS."
        warn "Open the phone URL over mobile data, not campus Wi-Fi."
        return 0
      fi
      sleep 3
    done
    warn "$label did not answer after ~40s; see $LOG_DIR/tunnel-*.log"
    return 1
  }
  verify_public_url "Backend tunnel"  "$BACKEND_PUBLIC"  "$HEALTH_PATH" || true
  verify_public_url "Frontend tunnel" "$FRONTEND_PUBLIC" "/" || true
fi

# --------------------------------------------------------------------------- #
# Persist state
# --------------------------------------------------------------------------- #

cat > "$RUNTIME_DIR/urls.env" <<EOF
# Generated by start-live-demo.sh on $(date -Is)
BACKEND_URL=$BACKEND_PUBLIC
FRONTEND_URL=$FRONTEND_PUBLIC
BACKEND_LOCAL=http://localhost:$BACKEND_PORT
FRONTEND_LOCAL=http://localhost:$FRONTEND_PORT
BACKEND_PORT=$BACKEND_PORT
FRONTEND_PORT=$FRONTEND_PORT
EOF

# --------------------------------------------------------------------------- #
# Optional config.js patch
# --------------------------------------------------------------------------- #

CONFIG_FILE=""
if [[ -f "$FRONTEND_DIR/config.js" ]]; then
  CONFIG_FILE="$FRONTEND_DIR/config.js"
else
  CONFIG_FILE="$(find "$FRONTEND_DIR" -maxdepth 2 -name 'config.js' -print -quit 2>/dev/null || true)"
fi

patch_frontend_config() {
  local url="$1" file="$2"
  mkdir -p "$RUNTIME_DIR"
  cp -- "$file" "$RUNTIME_DIR/config.js.bak"
  if sed -i -E "s|(API_URL[[:space:]]*:[[:space:]]*)[\"'][^\"']*[\"']|\1\"${url}\"|" "$file" \
     && grep -qF "$url" "$file"; then
    ok "API_URL -> $url"
    ok "Backup: $RUNTIME_DIR/config.js.bak"
  else
    warn "Could not rewrite API_URL automatically; edit $file by hand."
    cp -- "$RUNTIME_DIR/config.js.bak" "$file"
  fi
}

if (( PATCH_CONFIG == 1 )); then
  if [[ -n "$CONFIG_FILE" ]]; then
    info "Patching $CONFIG_FILE"
    patch_frontend_config "$BACKEND_PUBLIC" "$CONFIG_FILE"
  else
    warn "No config.js found under $FRONTEND_DIR — skipping --patch-config."
  fi
fi

# --------------------------------------------------------------------------- #
# Big banner
# --------------------------------------------------------------------------- #

border() { printf '%s\n' "${C_MAGENTA}╔══════════════════════════════════════════════════════════════════════╗${C_RESET}"; }
line()   { printf '%s\n' "${C_MAGENTA}║${C_RESET} $*"; }
divide() { printf '%s\n' "${C_MAGENTA}╠══════════════════════════════════════════════════════════════════════╣${C_RESET}"; }
bottom() { printf '%s\n' "${C_MAGENTA}╚══════════════════════════════════════════════════════════════════════╝${C_RESET}"; }

printf '\n'
border
line "${C_BOLD}ECOCRUZ LIVE DEMO — CambaTech 4.0${C_RESET}"
divide
line "${C_BOLD}${C_GREEN}BACKEND${C_RESET}  (NestJS + Prisma)"
line "  ${C_CYAN}${C_BOLD}${BACKEND_PUBLIC}${C_RESET}"
line "  Swagger : ${BACKEND_PUBLIC}/api/docs"
line "  Health  : ${BACKEND_PUBLIC}${HEALTH_PATH}"
divide
line "${C_BOLD}${C_GREEN}FRONTEND${C_RESET}  (open this on the phone)"
line "  ${C_CYAN}${C_BOLD}${FRONTEND_PUBLIC}${C_RESET}"
line "  Camera + GPS require HTTPS — these tunnel URLs are HTTPS."
divide
if [[ -n "$CONFIG_FILE" ]]; then
  line "${C_BOLD}Point the frontend at the tunnel backend${C_RESET}"
  line "  ${C_DIM}cd $ECO_ROOT/frontend && sed -i 's|API_URL:.*|API_URL: \"$BACKEND_PUBLIC\",|' $(basename "$CONFIG_FILE")${C_RESET}"
  line "  ${C_DIM}or re-run: $SCRIPT_DIR/start-live-demo.sh --patch-config${C_RESET}"
else
  line "${C_BOLD}config.js not found${C_RESET} — set the API base URL to:"
  line "  ${C_CYAN}${BACKEND_PUBLIC}${C_RESET}"
fi
divide
line "${C_BOLD}Logs${C_RESET}"
line "  ${C_DIM}$LOG_DIR/backend.log${C_RESET}"
line "  ${C_DIM}$LOG_DIR/frontend.log${C_RESET}"
if (( NO_TUNNEL == 0 )); then
  line "  ${C_DIM}$LOG_DIR/tunnel-backend.log${C_RESET}"
  line "  ${C_DIM}$LOG_DIR/tunnel-frontend.log${C_RESET}"
fi
divide
line "${C_BOLD}Press Ctrl+C to stop everything${C_RESET}"
bottom

if (( NO_TUNNEL == 0 )); then
  if command -v qrencode >/dev/null 2>&1; then
    printf '\n%s\n' "${C_DIM}Scan to open the frontend on a phone:${C_RESET}"
    qrencode -t ANSIUTF8 -m 1 "$FRONTEND_PUBLIC" || true
  else
    printf '\n%s\n' "${C_DIM}QR for the phone (optional): npx -y qrcode-terminal \"$FRONTEND_PUBLIC\"${C_RESET}"
  fi
fi

printf '\n%s\n' "${C_DIM}Phone tips: accept the location permission, keep the tab in the foreground,${C_RESET}"
printf '%s\n' "${C_DIM}and note that quick tunnels are ephemeral (new URL on every restart).${C_RESET}"
if (( NO_TUNNEL == 0 )); then
  printf '%s\n' "${C_DIM}If the phone is on campus Wi-Fi and cannot open the URL, switch to mobile data:${C_RESET}"
  printf '%s\n' "${C_DIM}some university DNS resolvers filter *.trycloudflare.com.${C_RESET}"
fi
printf '\n'

# --------------------------------------------------------------------------- #
# Monitor
# --------------------------------------------------------------------------- #

while :; do
  sleep 2
  for i in "${!PIDS[@]}"; do
    if ! kill -0 "${PIDS[$i]}" 2>/dev/null; then
      err "${NAMES[$i]} exited unexpectedly."
      show_log_tail "${LOGS[$i]}" 30
      exit 1
    fi
  done
done
