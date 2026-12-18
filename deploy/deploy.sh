#!/usr/bin/env bash
# Builds the site (v2/out) and the server, uploads both to the VPS and
# switches over. Run from anywhere in the repository after setup.sh:
#
#   deploy/deploy.sh
#
# DEPLOY_HOST (207.148.67.192) and DEPLOY_USER (root) pick the machine;
# SKIP_BUILD=1 uploads what is already built, DEPLOY_ARCH=arm64 builds the
# server for an ARM machine. Needs pnpm, Go, rsync and ssh.
set -euo pipefail

HOST="${DEPLOY_HOST:-207.148.67.192}"
LOGIN="${DEPLOY_USER:-root}@$HOST"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WEB=/var/www/hoangdesu.com
SUDO=$([ "${DEPLOY_USER:-root}" = root ] && echo "" || echo "sudo -n")
GOARCH="${DEPLOY_ARCH:-amd64}"

if [ "${SKIP_BUILD:-}" != 1 ]; then
  (cd "$ROOT/v2" && pnpm build)
  (cd "$ROOT/server" && CGO_ENABLED=0 GOOS=linux GOARCH="$GOARCH" go build -trimpath -ldflags='-s -w' -o "$ROOT/dist/hoangdesu-server" .)
fi

release=$(date -u +%Y%m%d%H%M%S)
echo "Uploading release $release to $LOGIN"
# files that did not change are hard links to the live release: only changes travel
rsync -az --chmod=D755,F644 --link-dest="$WEB/current/" "$ROOT/v2/out/" "$LOGIN:$WEB/releases/$release/"
rsync -az "$ROOT/dist/hoangdesu-server" "$LOGIN:/tmp/hoangdesu-server.$release"

# as variables in the command: ssh joins its arguments into one string, which
# would drop an empty one
ssh "$LOGIN" "release=$release sudo='$SUDO' bash -s" <<'REMOTE'
set -euo pipefail
WEB=/var/www/hoangdesu.com

$sudo install -m 755 "/tmp/hoangdesu-server.$release" /opt/hoangdesu/hoangdesu-server
rm -f "/tmp/hoangdesu-server.$release"
# open chats reconnect by themselves within a few seconds
$sudo systemctl restart hoangdesu

# the new pages go live in one step
ln -sfn "releases/$release" "$WEB/current.next"
mv -T "$WEB/current.next" "$WEB/current"
# keep the last three, to roll back by pointing current at an older one
ls -1dt "$WEB"/releases/* | tail -n +4 | xargs -r rm -rf

for _ in $(seq 20); do
  if curl -fsS http://127.0.0.1:8787/api/health >/dev/null; then
    echo "Live: release $release, server up"
    exit 0
  fi
  sleep 0.5
done
echo "The server did not come up: journalctl -u hoangdesu -n 50" >&2
exit 1
REMOTE
