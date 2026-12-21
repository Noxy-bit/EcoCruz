#!/usr/bin/env bash
# =============================================================================
# EcoCruz — secure environment setup (Supabase + Gemini + optional webhooks)
# =============================================================================
#   ./setup-env.sh           Interactive wizard -> writes <root>/backend-v2/.env
#   ./setup-env.sh --check   Validate the existing backend-v2/.env (no writes)
#   ./setup-env.sh --help
#
# Guarantees
#   * Secrets are read with `read -s`; they are never echoed, never logged.
#   * backend-v2/.env is written atomically with mode 600.
#   * backend-v2/.gitignore contains `.env`; an already-tracked .env is reported.
#   * Demo-critical flags are enforced:
#       PORT=3001, CORS_ORIGIN=*, DEMO_BYPASS_AUTH=true,
#       VISION_PROVIDER=gemini, VISION_FALLBACK_ON_ERROR=true
#
# Overrides: ECO_ROOT (defaults to the parent directory of this script).
# =============================================================================

set -Eeuo pipefail
IFS=$'\n\t'

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
ECO_ROOT="${ECO_ROOT:-$(cd -- "$SCRIPT_DIR/.." && pwd -P)}"
TMP_ENV_FILE=""
cleanup_tmp() { [[ -z "$TMP_ENV_FILE" ]] || rm -f -- "$TMP_ENV_FILE"; }
trap cleanup_tmp EXIT
BACKEND_DIR="${BACKEND_DIR:-$ECO_ROOT/backend-v2}"
ENV_EXAMPLE="$BACKEND_DIR/.env.example"
ENV_FILE="$BACKEND_DIR/.env"
BACKUP_DIR="$SCRIPT_DIR/backups"

if [[ -t 1 ]]; then
  C_RESET=$'\033[0m'; C_BOLD=$'\033[1m'; C_DIM=$'\033[2m'
  C_RED=$'\033[31m'; C_GREEN=$'\033[32m'; C_YELLOW=$'\033[33m'; C_CYAN=$'\033[36m'
else
  C_RESET=''; C_BOLD=''; C_DIM=''; C_RED=''; C_GREEN=''; C_YELLOW=''; C_CYAN=''
fi

info() { printf '%s\n' "${C_CYAN}::${C_RESET} $*" >&2; }
ok()   { printf '%s\n' "${C_GREEN}OK${C_RESET} $*" >&2; }
warn() { printf '%s\n' "${C_YELLOW}WARN${C_RESET} $*" >&2; }
err()  { printf '%s\n' "${C_RED}ERR${C_RESET} $*" >&2; }
die()  { err "$*"; exit 1; }

usage() {
  cat <<'USAGE'
EcoCruz environment setup

Usage:
  ./setup-env.sh            Interactive wizard, writes backend-v2/.env
  ./setup-env.sh --check    Validate the current backend-v2/.env, write nothing
  ./setup-env.sh --help     Show this help

Credentials you need at hand (Supabase Dashboard -> Project Settings):
  1. DATABASE_URL              Connect -> ORMs / Prisma (pooler, port 6543)
  2. DIRECT_URL                Connect -> Direct connection (port 5432) [optional but recommended]
  3. SUPABASE_URL              Project URL, https://<ref>.supabase.co
  4. SUPABASE_ANON_KEY         API Keys -> anon / publishable
  5. SUPABASE_SERVICE_ROLE_KEY API Keys -> service_role / secret (server only!)
  6. GEMINI_API_KEY            https://aistudio.google.com/apikey
  7. Optional: ALERT_WEBHOOK_URL, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID
USAGE
}

# --------------------------------------------------------------------------- #
# Small helpers
# --------------------------------------------------------------------------- #

mask() {
  local v="$1"
  if (( ${#v} <= 10 )); then printf '***'; else printf '%s…%s' "${v:0:4}" "${v: -4}"; fi
}

# Read KEY=value from a dotenv file without executing it.
env_get() {
  local key="$1" file="$2" line
  [[ -f "$file" ]] || return 1
  line="$(grep -m1 -E "^[[:space:]]*(export[[:space:]]+)?${key}=" "$file" || true)"
  [[ -n "$line" ]] || return 1
  line="${line#*=}"
  line="${line%$'\r'}"
  line="${line%\"}"; line="${line#\"}"
  line="${line%\'}"; line="${line#\'}"
  printf '%s' "$line"
}

# Quote a value only when the dotenv format requires it.
dotenv_value() {
  local v="$1"
  if [[ "$v" == *[\"\'\\\$\`]* || "$v" =~ [[:space:]] || "$v" == *'#'* ]]; then
    v="${v//\\/\\\\}"
    v="${v//\"/\\\"}"
    printf '"%s"' "$v"
  else
    printf '%s' "$v"
  fi
}

# Decode the "role" claim of a Supabase JWT (anon vs service_role).
jwt_role() {
  local token="$1" payload pad
  [[ "$token" == eyJ*.*.* ]] || return 1
  payload="${token#*.}"; payload="${payload%%.*}"
  payload="${payload//-/+}"; payload="${payload//_//}"
  pad=$(( (4 - ${#payload} % 4) % 4 ))
  (( pad > 0 )) && payload+="$(printf '=%.0s' $(seq 1 "$pad"))"
  printf '%s' "$payload" | base64 -d 2>/dev/null \
    | grep -o '"role"[[:space:]]*:[[:space:]]*"[^"]*"' | head -1 | cut -d'"' -f4
}

# --------------------------------------------------------------------------- #
# Validators (return 1 and print a reason on failure)
# --------------------------------------------------------------------------- #

validate_pg_url() {
  local v="$1"
  if [[ ! "$v" =~ ^postgres(ql)?:// ]]; then
    err "Must start with postgresql:// or postgres://"; return 1
  fi
  if [[ "$v" != *"@"* ]]; then
    err "Missing user:password@host part"; return 1
  fi
  if [[ "$v" == *"[YOUR"* || "$v" == *"YOUR_DB_PASSWORD"* || "$v" == *"YOUR-PASSWORD"* ]]; then
    err "Still contains a placeholder. Paste the real connection string."; return 1
  fi
  local creds="${v#*://}"; creds="${creds%%@*}"
  if [[ "$creds" == *"@"* ]]; then
    err "Password contains a raw '@'. URL-encode it as %40."; return 1
  fi
  return 0
}

validate_supabase_url() {
  local v="$1"
  [[ "$v" =~ ^https:// ]] || { err "Must start with https://"; return 1; }
  [[ "$v" == *".supabase.co"* ]] || warn "Does not look like a *.supabase.co URL; continuing."
  return 0
}

validate_anon_key() {
  local v="$1" role
  if [[ "$v" == sb_secret_* ]]; then
    err "That is a new-style SECRET key (sb_secret_...). Use the publishable key."
    return 1
  fi
  if role="$(jwt_role "$v")"; then
    if [[ "$role" == "service_role" ]]; then
      err "That is the SERVICE_ROLE key. Never put it in a client-visible slot."
      return 1
    fi
    [[ "$role" == "anon" ]] || warn "JWT role is '${role}', expected 'anon'."
  fi
  return 0
}

validate_service_key() {
  local v="$1" role
  if [[ "$v" == sb_publishable_* ]]; then
    err "That is a new-style PUBLISHABLE key. Paste the secret key (sb_secret_...)."
    return 1
  fi
  if role="$(jwt_role "$v")"; then
    if [[ "$role" == "anon" ]]; then
      err "That is the ANON key, not the service_role key. Paste the secret key."
      return 1
    fi
  fi
  return 0
}

validate_gemini_key() {
  local v="$1"
  [[ "$v" =~ ^AIza[0-9A-Za-z_-]{30,}$ ]] || warn "Does not look like a Google AI Studio key (AIza...). Continuing."
  return 0
}

# Normalise a Postgres URL: Supabase always needs TLS.
normalise_pg_url() {
  local v="$1"
  if [[ "$v" != *"sslmode="* ]]; then
    if [[ "$v" == *"?"* ]]; then v="${v}&sslmode=require"; else v="${v}?sslmode=require"; fi
  fi
  printf '%s' "$v"
}

# --------------------------------------------------------------------------- #
# Prompting
# --------------------------------------------------------------------------- #

# ask <label> <required 0|1> <secret 0|1> <validator-fn|-> <current-value|-->
ask() {
  local label="$1" required="$2" secret="$3" validator="$4" current="${5:-}"
  local prompt hint="" value=""

  [[ "$current" == "--" ]] && current=""
  [[ -n "$current" ]] && hint="(Enter keeps $(mask "$current"))"

  while :; do
    printf '  %-32s' "$label" >&2
    [[ -n "$hint" ]] && printf '%s  ' "${C_DIM}${hint}${C_RESET}" >&2
    printf '> ' >&2

    if [[ "$secret" == "1" ]]; then
      IFS= read -rs value || { printf '\n' >&2; err "Input cancelled."; return 1; }
      printf '\n' >&2
    else
      IFS= read -r value || { err "Input cancelled."; return 1; }
    fi

    value="${value%$'\r'}"
    value="${value#\"}"; value="${value%\"}"
    value="${value#\'}"; value="${value%\'}"

    if [[ -z "$value" ]]; then
      if [[ -n "$current" ]]; then value="$current"; break; fi
      if [[ "$required" == "1" ]]; then
        warn "This field is required."
        continue
      fi
      break
    fi

    if [[ "$validator" != "-" ]] && ! "$validator" "$value"; then
      continue
    fi
    break
  done

  printf '%s' "$value"
}

# --------------------------------------------------------------------------- #
# .env usage / mtime sanity
# --------------------------------------------------------------------------- #

check_env_file() {
  local file="$1" failures=0
  local required=(DATABASE_URL SUPABASE_URL SUPABASE_ANON_KEY SUPABASE_SERVICE_ROLE_KEY GEMINI_API_KEY)
  local enforced=(PORT CORS_ORIGIN DEMO_BYPASS_AUTH VISION_PROVIDER VISION_FALLBACK_ON_ERROR)
  local expected=(3001 "*" true gemini true)

  printf '\n%s\n' "${C_BOLD}Validating ${file}${C_RESET}"
  [[ -f "$file" ]] || { err "File not found. Run ./setup-env.sh first."; return 1; }

  local key val
  for key in "${required[@]}"; do
    val="$(env_get "$key" "$file" || true)"
    if [[ -z "$val" ]]; then
      err "${key} is missing"; failures=$((failures + 1))
    elif [[ "$val" == *"YOUR"* || "$val" == *"tu-"* ]]; then
      err "${key} still holds a placeholder"; failures=$((failures + 1))
    else
      ok "${key} = $(mask "$val")"
    fi
  done

  local i
  for i in "${!enforced[@]}"; do
    key="${enforced[$i]}"; val="$(env_get "$key" "$file" || true)"
    if [[ "$val" == "${expected[$i]}" ]]; then
      ok "${key}=${val}"
    else
      err "${key}=${val:-<missing>} (expected ${expected[$i]})"; failures=$((failures + 1))
    fi
  done

  local mode
  mode="$(stat -c '%a' "$file" 2>/dev/null || echo '?')"
  [[ "$mode" == "600" ]] || warn "Permissions are ${mode}; run: chmod 600 ${file}"

  if git -C "$BACKEND_DIR" rev-parse --git-dir >/dev/null 2>&1; then
    if git -C "$BACKEND_DIR" ls-files --error-unmatch .env >/dev/null 2>&1; then
      err ".env is TRACKED by git. Run: git -C ${BACKEND_DIR} rm --cached .env"
      failures=$((failures + 1))
    else
      ok ".env is not tracked by git"
    fi
  fi

  if (( failures > 0 )); then
    printf '\n%s\n' "${C_RED}Result: FAIL (${failures} problem(s))${C_RESET}"
    return 1
  fi
  printf '\n%s\n' "${C_GREEN}Result: PASS${C_RESET}"
  return 0
}

ensure_gitignore() {
  local gi="$BACKEND_DIR/.gitignore"
  if [[ ! -f "$gi" ]]; then
    printf '.env\n.env.local\nnode_modules\ndist\ncoverage\n*.log\n' > "$gi"
    ok "Created $gi with .env"
    return
  fi
  if grep -qxE '\.env' "$gi"; then
    ok "backend-v2/.gitignore already ignores .env"
  else
    printf '\n.env\n' >> "$gi"
    ok "Added .env to backend-v2/.gitignore"
  fi

  if git -C "$BACKEND_DIR" rev-parse --git-dir >/dev/null 2>&1; then
    if git -C "$BACKEND_DIR" check-ignore -q .env; then
      ok ".env is ignored by git"
    else
      warn ".env is NOT ignored by git. Check backend-v2/.gitignore before committing."
    fi
    if git -C "$BACKEND_DIR" ls-files --error-unmatch .env >/dev/null 2>&1; then
      err ".env is already tracked by git: git rm --cached .env (keeps the local file)"
    fi
  fi
}

# --------------------------------------------------------------------------- #
# Wizard
# --------------------------------------------------------------------------- #

wizard() {
  [[ -f "$ENV_EXAMPLE" ]] || die "Missing $ENV_EXAMPLE — cannot build backend-v2/.env."

  printf '\n%s\n' "${C_BOLD}EcoCruz / CambaTech 4.0 — secure environment setup${C_RESET}"
  printf '%s\n' "${C_DIM}Secrets are hidden while typing and never written to logs.${C_RESET}"
  printf '%s\n\n' "${C_DIM}Press Enter on a field to keep its current value.${C_RESET}"

  local cur_db cur_direct cur_url cur_anon cur_service cur_gemini
  cur_db="$(env_get DATABASE_URL "$ENV_FILE" || true)"
  cur_direct="$(env_get DIRECT_URL "$ENV_FILE" || true)"
  cur_url="$(env_get SUPABASE_URL "$ENV_FILE" || true)"
  cur_anon="$(env_get SUPABASE_ANON_KEY "$ENV_FILE" || true)"
  cur_service="$(env_get SUPABASE_SERVICE_ROLE_KEY "$ENV_FILE" || true)"
  cur_gemini="$(env_get GEMINI_API_KEY "$ENV_FILE" || true)"

  # Allow non-interactive prefill through the environment (CI, demos).
  cur_db="${DATABASE_URL:-$cur_db}"
  cur_direct="${DIRECT_URL:-$cur_direct}"
  cur_url="${SUPABASE_URL:-$cur_url}"
  cur_anon="${SUPABASE_ANON_KEY:-$cur_anon}"
  cur_service="${SUPABASE_SERVICE_ROLE_KEY:-$cur_service}"
  cur_gemini="${GEMINI_API_KEY:-$cur_gemini}"

  info "1/4  Supabase database"
  local database_url direct_url
  database_url="$(ask "DATABASE_URL" 1 1 validate_pg_url "$cur_db")" || exit 1
  database_url="$(normalise_pg_url "$database_url")"

  if [[ "$database_url" == *":6543"* || "$database_url" == *"pooler.supabase.com"* ]]; then
    info "Pooler detected (6543). Prisma DDL needs the direct 5432 connection."
  fi
  direct_url="$(ask "DIRECT_URL (optional)" 0 1 validate_pg_url "$cur_direct")" || exit 1
  [[ -n "$direct_url" ]] && direct_url="$(normalise_pg_url "$direct_url")"

  info "2/4  Supabase API keys"
  local supabase_url anon_key service_key
  supabase_url="$(ask "SUPABASE_URL" 1 0 validate_supabase_url "$cur_url")" || exit 1
  supabase_url="${supabase_url%/}"
  anon_key="$(ask "SUPABASE_ANON_KEY" 1 1 validate_anon_key "$cur_anon")" || exit 1
  service_key="$(ask "SUPABASE_SERVICE_ROLE_KEY" 1 1 validate_service_key "$cur_service")" || exit 1

  info "3/4  AI vision"
  local gemini_key
  gemini_key="$(ask "GEMINI_API_KEY" 1 1 validate_gemini_key "$cur_gemini")" || exit 1

  info "4/4  Optional alerting (press Enter to skip)"
  local webhook telegram_token telegram_chat
  webhook="$(ask "ALERT_WEBHOOK_URL" 0 0 - "$(env_get ALERT_WEBHOOK_URL "$ENV_FILE" || true)")" || exit 1
  telegram_token="$(ask "TELEGRAM_BOT_TOKEN" 0 1 - "$(env_get TELEGRAM_BOT_TOKEN "$ENV_FILE" || true)")" || exit 1
  telegram_chat="$(ask "TELEGRAM_CHAT_ID" 0 0 - "$(env_get TELEGRAM_CHAT_ID "$ENV_FILE" || true)")" || exit 1

  # -------------------------------------------------------------------------
  # Render .env from .env.example, keeping every unrelated key intact.
  # -------------------------------------------------------------------------
  mkdir -p "$BACKUP_DIR"
  chmod 700 "$BACKUP_DIR"
  if [[ -f "$ENV_FILE" ]]; then
    local backup="$BACKUP_DIR/env-backup-$(date +%Y%m%d-%H%M%S).env"
    ( umask 077; cp -- "$ENV_FILE" "$backup" )
    ok "Backup of previous .env: $backup"
  fi

  declare -A VALUES=()
  declare -A OVERRIDE=(
    [PORT]="3001"
    [CORS_ORIGIN]="*"
    [DEMO_BYPASS_AUTH]="true"
    [VISION_PROVIDER]="gemini"
    [VISION_FALLBACK_ON_ERROR]="true"
  )
  VALUES[DATABASE_URL]="$database_url"
  [[ -n "$direct_url" ]] && VALUES[DIRECT_URL]="$direct_url"
  VALUES[SUPABASE_URL]="$supabase_url"
  VALUES[SUPABASE_ANON_KEY]="$anon_key"
  VALUES[SUPABASE_SERVICE_ROLE_KEY]="$service_key"
  VALUES[GEMINI_API_KEY]="$gemini_key"
  VALUES[ALERT_WEBHOOK_URL]="$webhook"
  VALUES[TELEGRAM_BOT_TOKEN]="$telegram_token"
  VALUES[TELEGRAM_CHAT_ID]="$telegram_chat"

  TMP_ENV_FILE="$ENV_FILE.tmp.$$"

  declare -A HANDLED=()
  {
    printf '# Generated by infra/setup-env.sh on %s\n' "$(date -Is)"
    printf '# Never commit this file. backend-v2/.gitignore must keep ignoring it.\n\n'

    local line key
    while IFS= read -r line || [[ -n "$line" ]]; do
      if [[ "$line" =~ ^([A-Za-z_][A-Za-z0-9_]*)= ]]; then
        key="${BASH_REMATCH[1]}"
        HANDLED[$key]=1
        if [[ -n "${OVERRIDE[$key]+x}" ]]; then
          printf '%s=%s\n' "$key" "${OVERRIDE[$key]}"
        elif [[ -n "${VALUES[$key]+x}" ]]; then
          if [[ -n "${VALUES[$key]}" ]]; then
            printf '%s=%s\n' "$key" "$(dotenv_value "${VALUES[$key]}")"
          else
            printf '%s=\n' "$key"
          fi
        else
          printf '%s\n' "$line"
        fi
        if [[ "$key" == "DATABASE_URL" && -n "${VALUES[DIRECT_URL]+x}" ]]; then
          printf 'DIRECT_URL=%s\n' "$(dotenv_value "${VALUES[DIRECT_URL]}")"
          HANDLED[DIRECT_URL]=1
        fi
      else
        printf '%s\n' "$line"
      fi
    done < "$ENV_EXAMPLE"

    for key in $(printf '%s\n' "${!VALUES[@]}" | sort); do
      [[ -n "${HANDLED[$key]+x}" ]] && continue
      [[ -z "${VALUES[$key]}" ]] && continue
      printf '%s=%s\n' "$key" "$(dotenv_value "${VALUES[$key]}")"
    done
  } > "$TMP_ENV_FILE"

  chmod 600 "$TMP_ENV_FILE"
  mv -f -- "$TMP_ENV_FILE" "$ENV_FILE"
  TMP_ENV_FILE=""
  ok "Wrote $ENV_FILE (mode 600)"

  ensure_gitignore
  printf '\n'
  check_env_file "$ENV_FILE" || true

  cat <<NEXT

${C_BOLD}Next steps${C_RESET}
  1. Apply the schema + generate Prisma client + seed:
       ${C_CYAN}$SCRIPT_DIR/bootstrap-supabase.sh${C_RESET}
  2. Start the live demo (backend + frontend + HTTPS tunnels):
       ${C_CYAN}$SCRIPT_DIR/start-live-demo.sh${C_RESET}

${C_DIM}Supabase dashboard: https://supabase.com/dashboard/project/_/settings/database${C_RESET}
NEXT
}

# --------------------------------------------------------------------------- #
# Entrypoint
# --------------------------------------------------------------------------- #

case "${1:-}" in
  --help|-h) usage; exit 0 ;;
  --check)   check_env_file "$ENV_FILE"; exit $? ;;
  "")        wizard ;;
  *)         err "Unknown option: $1"; usage; exit 2 ;;
esac
