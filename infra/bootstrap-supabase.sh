#!/usr/bin/env bash
# =============================================================================
# EcoCruz — Supabase bootstrap (schema + Prisma + seed + verification)
# =============================================================================
#   ./bootstrap-supabase.sh              Full run
#   ./bootstrap-supabase.sh --count-only Only verify the seeded row counts
#   ./bootstrap-supabase.sh --skip-seed  Schema + Prisma only
#   ./bootstrap-supabase.sh --help
#
# What it does
#   1. Loads <root>/backend-v2/.env
#   2. Applies supabase/schema.sql through psql when available; otherwise
#      prints the exact SQL Editor steps and keeps going
#   3. npx prisma generate -> npx prisma db push -> npm run prisma:seed
#   4. Verifies organizations / hydrants / legal_frameworks / institutions
#      and prints PASS or FAIL
#
# DDL uses DIRECT_URL when present: schema.prisma only declares DATABASE_URL,
# and pgBouncer (port 6543) cannot run DDL.
#
# Overrides: ECO_ROOT
# =============================================================================

set -Eeuo pipefail
IFS=$'\n\t'

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
ECO_ROOT="${ECO_ROOT:-$(cd -- "$SCRIPT_DIR/.." && pwd -P)}"
BACKEND_DIR="${BACKEND_DIR:-$ECO_ROOT/backend-v2}"
DATA_DIR="${DATA_DIR:-$ECO_ROOT/data-v2}"
ENV_FILE="${ENV_FILE:-$BACKEND_DIR/.env}"
SCHEMA_SQL="$BACKEND_DIR/supabase/schema.sql"

if [[ -t 1 ]]; then
  C_RESET=$'\033[0m'; C_BOLD=$'\033[1m'; C_DIM=$'\033[2m'
  C_RED=$'\033[31m'; C_GREEN=$'\033[32m'; C_YELLOW=$'\033[33m'; C_CYAN=$'\033[36m'
else
  C_RESET=''; C_BOLD=''; C_DIM=''; C_RED=''; C_GREEN=''; C_YELLOW=''; C_CYAN=''
fi

STEP=0
info()  { printf '%s\n' "${C_CYAN}::${C_RESET} $*"; }
ok()    { printf '%s\n' "${C_GREEN}OK${C_RESET} $*"; }
warn()  { printf '%s\n' "${C_YELLOW}WARN${C_RESET} $*"; }
err()   { printf '%s\n' "${C_RED}ERR${C_RESET} $*"; }
die()   { err "$*"; exit 1; }
step()  { STEP=$((STEP + 1)); printf '\n%s\n' "${C_BOLD}[${STEP}] $*${C_RESET}"; }
hr()    { printf '%s\n' "${C_DIM}--------------------------------------------------------------${C_RESET}"; }

usage() {
  cat <<'USAGE'
EcoCruz Supabase bootstrap

Usage:
  ./bootstrap-supabase.sh                Apply schema, push Prisma, seed, verify
  ./bootstrap-supabase.sh --count-only   Verify row counts only (no writes)
  ./bootstrap-supabase.sh --skip-schema  Do not run supabase/schema.sql
  ./bootstrap-supabase.sh --skip-seed    Do not seed
  ./bootstrap-supabase.sh --demo         Seed demo accounts and data (disposable databases only)
  ./bootstrap-supabase.sh --help

Requires backend-v2/.env (run ./setup-env.sh first).
USAGE
}

COUNT_ONLY=0
SKIP_SCHEMA=0
SKIP_SEED=0
DEMO_SEED=0

while (( $# > 0 )); do
  case "$1" in
    --count-only) COUNT_ONLY=1 ;;
    --skip-schema) SKIP_SCHEMA=1 ;;
    --skip-seed)   SKIP_SEED=1 ;;
    --demo)        DEMO_SEED=1 ;;
    --help|-h)     usage; exit 0 ;;
    *)             err "Unknown option: $1"; usage; exit 2 ;;
  esac
  shift
done

# --------------------------------------------------------------------------- #
# Load .env without executing it
# --------------------------------------------------------------------------- #

load_env() {
  local file="$1" line key value
  [[ -f "$file" ]] || die "Missing $file — run ./setup-env.sh first."

  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line%$'\r'}"
    [[ -z "${line//[[:space:]]/}" ]] && continue
    [[ "$line" =~ ^[[:space:]]*# ]] && continue
    [[ "$line" =~ ^[[:space:]]*(export[[:space:]]+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)$ ]] || continue
    key="${BASH_REMATCH[2]}"
    value="${BASH_REMATCH[3]}"
    value="${value%\"}"; value="${value#\"}"
    value="${value%\'}"; value="${value#\'}"
    export "$key=$value"
  done < "$file"
}

project_ref() {
  local url="${SUPABASE_URL:-}" ref
  [[ -n "$url" ]] || return 1
  ref="${url#https://}"; ref="${ref#http://}"; ref="${ref%%.*}"
  printf '%s' "$ref"
}

sql_editor_url() {
  local ref
  if ref="$(project_ref)"; then
    printf 'https://supabase.com/dashboard/project/%s/sql/new' "$ref"
  else
    printf 'https://supabase.com/dashboard/project/_/sql/new'
  fi
}

manual_schema_instructions() {
  printf '\n'
  printf '%s\n' "${C_YELLOW}Manual step required — apply the schema in the Supabase SQL Editor:${C_RESET}"
  printf '  1. Open: %s\n' "$(sql_editor_url)"
  printf '  2. Paste the full contents of: %s\n' "$SCHEMA_SQL"
  printf '  3. Press "Run" (it is idempotent, safe to re-run).\n'
  printf '  4. Come back here and press Enter to continue.\n\n'
  if [[ -t 0 ]]; then
    printf '%s' "Press Enter when the SQL Editor run finished... "
    IFS= read -r _ || true
    printf '\n'
  else
    warn "Non-interactive shell: continuing without waiting."
  fi
}

continue_prompt() {
  [[ -t 0 ]] || return 0
  printf '%s' "Continue anyway? [Y/n] "
  local answer=""
  IFS= read -r answer || true
  case "${answer:-Y}" in
    y|Y|yes|YES|"") return 0 ;;
    *) die "Aborted by user." ;;
  esac
}

# --------------------------------------------------------------------------- #
# Resolve the URL used for DDL/queries
# --------------------------------------------------------------------------- #

resolve_db_url() {
  local chosen url
  if [[ -n "${DIRECT_URL:-}" ]]; then
    chosen="$DIRECT_URL"
    ok "Using DIRECT_URL (port 5432) for schema/DDL/prisma" >&2
  else
    chosen="${DATABASE_URL:-}"
    if [[ "${chosen}" == *":6543"* || "${chosen}" == *"pooler.supabase.com"* ]]; then
      warn "DATABASE_URL points at the pgBouncer pooler (6543)." >&2
      warn "Prisma DDL may fail. Add DIRECT_URL to backend-v2/.env if it does." >&2
    fi
  fi
  [[ -n "$chosen" ]] || die "DATABASE_URL is empty in $ENV_FILE." >&2
  printf '%s' "$chosen"
}

# --------------------------------------------------------------------------- #
# Schema
# --------------------------------------------------------------------------- #

apply_schema() {
  step "Applying supabase/schema.sql"

  if [[ ! -f "$SCHEMA_SQL" ]]; then
    warn "Not found: $SCHEMA_SQL — skipping (prisma db push will create the tables)."
    return 0
  fi

  if ! command -v psql >/dev/null 2>&1; then
    warn "psql is not installed on this machine."
    manual_schema_instructions
    return 0
  fi

  local log="$SCRIPT_DIR/logs/schema-apply.log"
  mkdir -p "$(dirname "$log")"

  info "psql $(psql --version | awk '{print $3}') -> $(printf '%s' "$DB_URL" | sed -E 's#://[^@]*@#://***@#')"
  if psql "$DB_URL" -X -q -f "$SCHEMA_SQL" >"$log" 2>&1; then
    ok "schema.sql applied cleanly (log: $log)"
    return 0
  fi

  local errors
  errors="$(grep -cE '^(ERROR|FATAL)' "$log" || true)"
  err "psql reported ${errors:-?} error(s). Full log: $log"
  tail -n 15 "$log" | sed 's/^/    /'
  warn "Non-fatal for the demo as long as prisma db push succeeds."
  warn "For Storage + Realtime extras, paste schema.sql in the SQL Editor:"
  printf '    %s\n' "$(sql_editor_url)"

  if [[ ! -t 0 ]]; then
    warn "Non-interactive shell: continuing."
    return 0
  fi
  continue_prompt
}

# --------------------------------------------------------------------------- #
# Prisma
# --------------------------------------------------------------------------- #

run_prisma() {
  step "Prisma: generate + db push"
  cd "$BACKEND_DIR"

  if [[ ! -d node_modules ]]; then
    info "node_modules missing — running npm install"
    npm install
  fi

  info "npx prisma generate"
  if ! npx prisma generate; then
    die "prisma generate failed. Check backend-v2/prisma/schema.prisma."
  fi
  ok "Prisma client generated"

  info "npx prisma db push"
  # DATABASE_URL already points at the direct connection for this run.
  if npx prisma db push --skip-generate; then
    ok "Database schema in sync"
  else
    err "prisma db push failed."
    printf '%s\n' "  Common causes:"
    printf '%s\n' "    - pgBouncer port 6543: set DIRECT_URL in backend-v2/.env and re-run"
    printf '%s\n' "    - Destructive drift: inspect, then run 'npx prisma db push --accept-data-loss' manually"
    printf '%s\n' "    - Wrong password: URL-encode special characters (@ -> %40)"
    continue_prompt
  fi
}

seed_database() {
  step "Seeding database"

  if [[ ! -d "$DATA_DIR" ]]; then
    warn "Missing data directory: $DATA_DIR"
    warn "The seed reads JSON from there. Skipping seed."
    return 0
  fi

  cd "$BACKEND_DIR"
  if (( DEMO_SEED == 1 )); then
    warn "Seeding demo accounts and data; use only a disposable database." >&2
    npm run prisma:seed || die "Demo seed failed."
  else
    ECOCRUZ_DATA_DIR="$DATA_DIR" ./node_modules/.bin/tsx prisma/seed-base.ts || die "Base seed failed."
  fi
  ok "Seed finished"
}

# --------------------------------------------------------------------------- #
# Verification
# --------------------------------------------------------------------------- #

verify_counts() {
  step "Verifying seeded records"

  local output rc=0
  output="$(
    cd "$BACKEND_DIR" && DATABASE_URL="$DB_URL" DEMO_SEED="$DEMO_SEED" node - <<'NODE' 2>&1
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const targets = [
  ['organizations',    () => prisma.organization.count()],
  ['zones',            () => prisma.zone.count()],
  ['hydrants',         () => prisma.hydrant.count()],
];
if (process.env.DEMO_SEED === '1') targets.push(
  ['legal_frameworks', () => prisma.legalFramework.count()],
  ['institutions',     () => prisma.institution.count()],
);

(async () => {
  let failed = 0;
  for (const [name, fn] of targets) {
    try {
      const count = await fn();
      const status = count > 0 ? 'PASS' : 'FAIL';
      if (count === 0) failed += 1;
      console.log(`${status}  ${name.padEnd(18)} ${String(count).padStart(6)}`);
    } catch (error) {
      const name = (error && error.name) || 'ERROR';
      const code = (error && (error.errorCode || error.code)) || name;
      const hint = code === 'P2021' || code === 'P2022'
        ? 'table missing'
        : name === 'PrismaClientInitializationError' ? 'cannot connect' : code;
      const detail = String((error && error.message) || '')
        .replace(/:\/\/[^@\s]*@/g, '://***@')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 90);
      console.log(`FAIL  ${hint.padEnd(18)} ${detail}`);
      failed += 1;
    }
  }
  await prisma.$disconnect().catch(() => {});
  process.exit(failed > 0 ? 1 : 0);
})();
NODE
  )" || rc=$?

  printf '%s\n' "$output" | sed 's/^/    /'

  if (( rc == 0 )); then
    hr
    printf '%s\n' "${C_GREEN}${C_BOLD}PASS${C_RESET} — Required seed records are present."
    return 0
  fi

  hr
  printf '%s\n' "${C_RED}${C_BOLD}FAIL${C_RESET} — one or more tables are empty or missing."
  printf '%s\n' "  Hints:"
  printf '%s\n' "    - 'table missing'  -> schema not applied: paste backend-v2/supabase/schema.sql in the SQL Editor"
  printf '%s\n' "    - count 0          -> seed did not run: ./bootstrap-supabase.sh --skip-schema"
  printf '%s\n' "    - P1001/P1000      -> network/credentials: check DATABASE_URL and sslmode=require"
  return 1
}

# --------------------------------------------------------------------------- #
# Main
# --------------------------------------------------------------------------- #

printf '\n%s\n' "${C_BOLD}EcoCruz / CambaTech 4.0 — Supabase bootstrap${C_RESET}"
printf '%s\n' "${C_DIM}Env: $ENV_FILE${C_RESET}"

load_env "$ENV_FILE"
ok "Loaded $ENV_FILE"

DB_URL="$(resolve_db_url)"
export DATABASE_URL="$DB_URL"

if (( COUNT_ONLY == 1 )); then
  verify_counts
  exit $?
fi

(( SKIP_SCHEMA == 0 )) && apply_schema
run_prisma
(( SKIP_SEED == 0 )) && seed_database

verify_counts
