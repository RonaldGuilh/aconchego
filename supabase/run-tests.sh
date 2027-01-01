#!/usr/bin/env bash
# Sobe um Postgres temporário, aplica a migração e roda os testes de isolamento.
set -euo pipefail
# initdb não roda como root: reexecuta como usuário postgres
if [ "$(id -u)" = 0 ]; then chmod -R a+rX "$(dirname "$0")"; exec runuser -u postgres -- "$0" "$@"; fi
cd "$(dirname "$0")"
PGBIN=$(ls -d /usr/lib/postgresql/*/bin | tail -1)
DIR=$(mktemp -d); PORT=${PORT:-54329}
trap '"$PGBIN/pg_ctl" -D "$DIR" stop -m fast >/dev/null 2>&1 || true; rm -rf "$DIR"' EXIT
"$PGBIN/initdb" -D "$DIR" -U postgres >/dev/null 2>&1
"$PGBIN/pg_ctl" -D "$DIR" -o "-p $PORT -k $DIR" -l "$DIR/log" start >/dev/null
P="psql -h $DIR -p $PORT -U postgres -d postgres -v ON_ERROR_STOP=1 -q"
$P -f tests/00_shim_supabase.sql
for m in migrations/*.sql; do $P -f "$m"; done
$P -f tests/01_helpers.sql
for t in tests/[1-9]*.sql; do $P -f "$t" || exit 1; done 2>&1 >/dev/null | sed -E 's/^psql:[^ ]+ NOTICE:  /  /'
