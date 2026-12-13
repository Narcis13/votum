#!/bin/sh
# Backup zilnic al volumului de date (DB SQLite + documente + chei).
# Rulează din cron pe gazdă:  15 3 * * *  /opt/deacord/deploy/backup.sh
# Păstrează ultimele 14 arhive local; copiază-le și în afara serverului
# (ex. rclone către un Storage Box / S3) — un backup pe același disc nu e backup.
set -eu
DEST="${BACKUP_DIR:-/var/backups/deacord}"
STAMP="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$DEST"
# Copie consistentă a bazei de date (SQLite online backup), apoi arhiva completă.
# docker exec direct pe container: merge din cron, din orice director, cu oricare compose.
docker exec "${APP_CONTAINER:-deacord-app-1}" node -e "
  const Database = require('better-sqlite3');
  const db = new Database('/data/deacord.db', { readonly: true });
  db.backup('/data/deacord.backup.db').then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
"
docker run --rm -v deacord_deacord-data:/data:ro -v "$DEST":/backup alpine \
  tar czf "/backup/deacord-$STAMP.tar.gz" --exclude=deacord.db --exclude='deacord.db-*' -C /data .
ls -1t "$DEST"/deacord-*.tar.gz | tail -n +15 | xargs -r rm -f
echo "backup ok: $DEST/deacord-$STAMP.tar.gz"
