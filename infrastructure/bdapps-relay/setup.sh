#!/usr/bin/env bash
# Turns a fresh Ubuntu server into the fixed-IP relay between the KAAJ API and
# BDApps. BDApps only accepts allow-listed single IP addresses and Render sends
# from shared ranges, so the API calls this server and it calls BDApps.
#
#   sudo bash setup.sh relay.example.com          install, or run again to update
#   bash setup.sh relay.example.com --print-config
#
# Holds no BDApps credentials: they pass through inside TLS and are not logged.
set -euo pipefail

DOMAIN="${1:-}"
[[ "$DOMAIN" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || { echo "Usage: sudo bash setup.sh <domain>" >&2; exit 1; }
# Outbound ranges of the API host (Render > service > Connect).
ALLOWED_RANGES="${ALLOWED_RANGES:-74.220.52.0/24 74.220.60.0/24}"
SECRET_FILE=/root/kaaj-relay-path
WEBROOT=/var/www/kaaj-relay

print_config() {
  local allow="" range
  for range in $ALLOWED_RANGES; do allow+="    allow $range;"$'\n'; done
  cat <<'NGINX' | sed -e "s|@DOMAIN@|$DOMAIN|g" -e "s|@SECRET@|$1|g" -e "s|@WEBROOT@|$WEBROOT|g" | awk -v allow="$allow" '/@ALLOW@/ { printf "%s", allow; next } { print }'
# Written by setup.sh. No request path is logged: it holds the secret part.
log_format kaaj_relay '$time_iso8601 $remote_addr $status $upstream_status $request_time';

server {
  listen 80;
  server_name @DOMAIN@;
  location /.well-known/acme-challenge/ { root @WEBROOT@; }
  location / { return 404; }
}

server {
  listen 443 ssl;
  server_name @DOMAIN@;
  ssl_certificate /etc/letsencrypt/live/@DOMAIN@/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/@DOMAIN@/privkey.pem;
  ssl_protocols TLSv1.2 TLSv1.3;
  server_tokens off;
  access_log /var/log/nginx/kaaj-relay.log kaaj_relay;
  error_log /var/log/nginx/kaaj-relay.error.log crit;

  location / { return 404; }

  # Only the calls the API makes.
  location ~ ^/@SECRET@(?<bdapps_path>/subscription/(otp/request|otp/verify|getStatus|send)|/sms/send)$ {
@ALLOW@
    deny all;
    if ($request_method != POST) { return 405; }
    client_max_body_size 8k;

    # IPv4 only: that is the allow-listed address.
    resolver 127.0.0.53 valid=300s ipv6=off;
    set $bdapps developer.bdapps.com;
    proxy_pass https://$bdapps$bdapps_path;
    proxy_http_version 1.1;
    proxy_set_header Host $bdapps;
    proxy_set_header Connection "";
    proxy_ssl_server_name on;
    proxy_ssl_name $bdapps;
    proxy_ssl_verify on;
    proxy_ssl_verify_depth 3;
    proxy_ssl_trusted_certificate /etc/ssl/certs/ca-certificates.crt;
    # Never send an OTP or SMS twice.
    proxy_next_upstream off;
    proxy_connect_timeout 5s;
    proxy_read_timeout 11s;
  }
}
NGINX
}

if [[ "${2:-}" == "--print-config" ]]; then
  print_config "${RELAY_SECRET:-example}"
  exit 0
fi
[[ $EUID -eq 0 ]] || { echo "Run as root (sudo)." >&2; exit 1; }

# The address BDApps will see, and the one the domain must point to.
SERVER_IP="$(ip -4 route get 1.1.1.1 | sed -nE 's/.* src ([0-9.]+).*/\1/p')"
DOMAIN_IP="$(getent ahostsv4 "$DOMAIN" | awk 'NR==1 { print $1 }' || true)"
if [[ "$DOMAIN_IP" != "$SERVER_IP" ]]; then
  echo "$DOMAIN points to '${DOMAIN_IP:-nothing}', but this server is $SERVER_IP." >&2
  echo "Fix the DNS record (DNS only, no proxy), wait a few minutes, run again." >&2
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -yq nginx certbot ufw unattended-upgrades openssl ca-certificates

ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

if [[ ! -s "$SECRET_FILE" ]]; then
  (umask 077; openssl rand -hex 24 > "$SECRET_FILE")
fi
SECRET="$(cat "$SECRET_FILE")"

mkdir -p "$WEBROOT"
rm -f /etc/nginx/sites-enabled/default
SITE=/etc/nginx/conf.d/kaaj-relay.conf
if [[ ! -s "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" ]]; then
  # Port 80 only, until the certificate exists.
  printf 'server { listen 80; server_name %s; location / { root %s; } }\n' "$DOMAIN" "$WEBROOT" > "$SITE"
  nginx -t
  systemctl reload-or-restart nginx
  certbot certonly --webroot -w "$WEBROOT" -d "$DOMAIN" --non-interactive \
    --agree-tos --register-unsafely-without-email \
    --deploy-hook "systemctl reload nginx"
fi
(umask 077; print_config "$SECRET" > "$SITE")
nginx -t
systemctl enable nginx
systemctl reload-or-restart nginx

(umask 077; echo "https://$DOMAIN/$SECRET" > /root/kaaj-relay-url)

cat <<DONE

Relay ready.
  IP for the BDApps allow-list: $SERVER_IP
  BDAPPS_API_BASE for the API service is private and saved on this server in
  /root/kaaj-relay-url. Read it in your own terminal and paste it into the host's
  settings only.
DONE
