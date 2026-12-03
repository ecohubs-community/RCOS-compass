#!/usr/bin/env bash
# Nightly snapshot of a Compass instance on Plesk — the database and the
# uploads, together, through `scripts/snapshot.mjs` (SQLite `VACUUM INTO`, so it
# is consistent while the instance serves).
#
# Run from root's crontab shortly before Plesk's own scheduled backup, so that
# backup — and its remote storage — carries a consistent copy rather than a live
# database file copied mid-write. README, Deployment → Backups.
#
#   30 23 * * * /usr/local/sbin/compass-snapshot
#
# Silent on success; anything it prints is a failure, which cron mails.
set -euo pipefail

APP_USER="${APP_USER:-ecohubs.community_0muykda3vgy}"
APP_ROOT="${APP_ROOT:-/var/www/vhosts/ecohubs.community/compass.ecohubs.community}"
DATA_DIR="${DATA_DIR:-/var/www/vhosts/ecohubs.community/compass-data}"
BACKUP_DIR="${BACKUP_DIR:-/var/www/vhosts/ecohubs.community/compass-backups}"
NODE_BIN="${NODE_BIN:-/opt/plesk/node/24/bin}"
KEEP="${KEEP:-14}"

as_app() {
	sudo -u "$APP_USER" env PATH="$NODE_BIN:/usr/bin:/bin" \
		DATABASE_URL="file:$DATA_DIR/compass.db" UPLOAD_DIR="$DATA_DIR/uploads" "$@"
}

stamp="$(date -u +%Y-%m-%dT%H%MZ)"
work="$BACKUP_DIR/.work-$stamp"
archive="$BACKUP_DIR/compass-$stamp.tar.gz"
trap 'rm -rf "$work"' EXIT

cd "$APP_ROOT"
as_app node scripts/snapshot.mjs "$work" >/dev/null
taken="$(find "$work" -mindepth 1 -maxdepth 1 -type d | head -n 1)"

# A snapshot nobody checked is a hope. Refuse to keep one SQLite cannot read.
check="$(as_app node -e "
const D = require('$APP_ROOT/node_modules/better-sqlite3');
const db = new D(process.argv[1], { readonly: true });
console.log(db.pragma('integrity_check', { simple: true }));
" "$taken/db.sqlite")"
if [ "$check" != "ok" ]; then
	echo "compass-snapshot: integrity check failed for $taken: $check" >&2
	exit 1
fi

tar -czf "$archive.part" -C "$taken" db.sqlite uploads
mv "$archive.part" "$archive"
chown "$APP_USER":psacln "$archive"
chmod 640 "$archive"

# Keep the newest $KEEP; Plesk's backup keeps its own history on top.
ls -1t "$BACKUP_DIR"/compass-*.tar.gz | tail -n +"$((KEEP + 1))" | xargs -r rm -f
