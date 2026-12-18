#!/usr/bin/env bash
# One-time setup of the VPS (Ubuntu or Debian, nginx installed), run as root:
#
#   scp -r deploy root@207.148.67.192:/tmp/ && ssh root@207.148.67.192 bash /tmp/deploy/setup.sh [deploy-user]
#
# deploy-user is the account deploy.sh logs in as (root if left out); it gets
# the web folder, and needs passwordless sudo for the server's binary and
# systemctl. Safe to run again: it keeps an existing /etc/hoangdesu/env.
set -euo pipefail

OWNER="${1:-root}"
HERE="$(cd "$(dirname "$0")" && pwd)"

install -d -m 755 /opt/hoangdesu /var/www/hoangdesu.com/releases
chown -R "$OWNER" /var/www/hoangdesu.com

install -d -m 750 /etc/hoangdesu
if [ ! -f /etc/hoangdesu/env ]; then
  (
    umask 077
    cat > /etc/hoangdesu/env <<EOF
# read by hoangdesu.service: restart it after a change
ADMIN_TOKEN=$(head -c 32 /dev/urandom | base64 | tr -d '/+=')
# pages on other origins allowed to open the chat, comma-separated (the site itself always can)
ALLOWED_ORIGINS=
EOF
  )
fi

install -m 644 "$HERE/hoangdesu.service" /etc/systemd/system/hoangdesu.service
install -m 644 "$HERE/nginx/hoangdesu.com.conf" /etc/nginx/sites-available/hoangdesu.com
ln -sfn /etc/nginx/sites-available/hoangdesu.com /etc/nginx/sites-enabled/hoangdesu.com

systemctl daemon-reload
# it starts on the first deploy, once there is a binary to run
systemctl enable hoangdesu
nginx -t
systemctl reload nginx

echo "Set up. The admin token is in /etc/hoangdesu/env; now run deploy/deploy.sh from the repository."
