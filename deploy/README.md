# Deploying to the VPS

The whole site runs on one Linux VPS (207.148.67.192) with nginx:

- nginx serves the static export of `v2/` from `/var/www/hoangdesu.com/current`
  and passes `/api/` to the Go server in `server/`
- the server runs as `hoangdesu.service`, listening on `127.0.0.1:8787`, with
  its SQLite file in `/var/lib/hoangdesu/chat.db`
- `/world3` redirects to `/`, where the jungle now lives

| File | Goes to |
| --- | --- |
| `nginx/hoangdesu.com.conf` | `/etc/nginx/sites-available/hoangdesu.com` |
| `hoangdesu.service` | `/etc/systemd/system/hoangdesu.service` |
| `setup.sh` | run once on the VPS |
| `deploy.sh` | run from the repository (or by `.github/workflows/deploy.yml`) for every release |

## First time

1. Set the VPS up, as root (Ubuntu or Debian with nginx installed):

   ```bash
   scp -r deploy root@207.148.67.192:/tmp/
   ssh root@207.148.67.192 bash /tmp/deploy/setup.sh
   ```

   This installs the nginx site and the service, and writes
   `/etc/hoangdesu/env` with a fresh `ADMIN_TOKEN`. To deploy as another user,
   pass it (`setup.sh deployer`); that user needs passwordless `sudo`. If the
   firewall is on (`ufw status`), let the web in: `ufw allow 'Nginx Full'`.
   The server is built for x86-64, which Vultr's vc2 plans are;
   `DEPLOY_ARCH=arm64` builds it for ARM.

2. Deploy from your machine (needs pnpm, Go, rsync and ssh):

   ```bash
   deploy/deploy.sh
   ```

   The site is then up at http://207.148.67.192. Walking around together in
   the jungle needs HTTPS (browsers only allow WebRTC on secure pages), so:

3. Point `hoangdesu.com` and `www` at 207.148.67.192 (an A record at
   Cloudflare; new records are proxied by default, so read "Cloudflare" below
   first), then on the VPS:

   ```bash
   apt install certbot python3-certbot-nginx
   certbot --nginx -d hoangdesu.com -d www.hoangdesu.com
   ```

4. Once the domain points here, turn off GitHub Pages for the repository
   (Settings > Pages), which the site used to be served from.

## Every release

Push to `main`: `.github/workflows/deploy.yml` tests the server, builds both
and runs `deploy.sh`. It is skipped until these are set in the repository
(Settings > Secrets and variables > Actions):

- variable `DEPLOY_HOST` = `207.148.67.192`, and `DEPLOY_USER` if not root
- variable `DEPLOY_KNOWN_HOSTS` = the output of `ssh-keyscan 207.148.67.192`
- secret `DEPLOY_SSH_KEY` = a private key whose public half is in the deploy
  user's `~/.ssh/authorized_keys` (make one just for this: `ssh-keygen -t ed25519`)

Or run `deploy/deploy.sh` by hand. Each release goes to its own folder and
`current` is swapped in one step, so visitors never see half a site; the last
three stay, and pointing `current` back at one rolls back:

```bash
ln -sfn releases/20261218093000 /var/www/hoangdesu.com/current
```

## Cloudflare

If the domain is proxied through Cloudflare (orange cloud), nginx sees
Cloudflare's addresses instead of the visitors', and the chat's per-address
limits would lump everyone together. Tell nginx to trust Cloudflare's header:

```bash
{
  for ip in $(curl -s https://www.cloudflare.com/ips-v4) $(curl -s https://www.cloudflare.com/ips-v6); do
    echo "set_real_ip_from $ip;"
  done
  echo "real_ip_header CF-Connecting-IP;"
} > /etc/nginx/snippets/cloudflare-real-ip.conf
```

then uncomment its `include` in the site config and `systemctl reload nginx`.
Cloudflare passes WebSockets through on every plan.

## Looking after it

```bash
systemctl status hoangdesu
journalctl -u hoangdesu -f          # JSON lines: joins, messages, refusals
curl -H "Authorization: Bearer $ADMIN_TOKEN" http://127.0.0.1:8787/api/admin/stats
```

Each open chat holds two nginx connections (visitor and server), and Ubuntu's
default of 768 per worker caps a one-CPU box at about 380 chatting visitors.
Raise `worker_connections` in `/etc/nginx/nginx.conf` if it ever gets close.

The database is one file, `/var/lib/hoangdesu/chat.db` (systemd keeps it in
`/var/lib/private/hoangdesu`, as the service runs as a throwaway user). The
admin routes cover the usual needs; to look inside, copy it while the service runs with
`sqlite3 /var/lib/hoangdesu/chat.db ".backup /tmp/chat.db"` and open the copy.
No backups run yet: Litestream can stream it to any S3-compatible bucket
(Cloudflare R2's free tier is plenty). Never copy the live file with `cp`.
