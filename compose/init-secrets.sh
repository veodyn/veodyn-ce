#!/bin/sh
set -eu

DIR="${VEODYN_SECRETS_DIR:-/run/veodyn}"
REDASH_DIR="$DIR/redash"
FRONTEND_DIR="$DIR/frontend"
SERVICE_DIR="$DIR/service"
OWNER_UID=1000

random_token() {
	od -An -tx1 -N 24 /dev/urandom | tr -d ' \n'
}

mkdir -p "$REDASH_DIR" "$FRONTEND_DIR" "$SERVICE_DIR"

if [ -f "$REDASH_DIR/redash-secrets.env" ]; then
	echo "init-secrets: redash-secrets.env already present, leaving it alone"
else
	umask 077
	{
		printf 'REDASH_COOKIE_SECRET=%s\n' "$(random_token)"
		printf 'REDASH_SECRET_KEY=%s\n' "$(random_token)"
	} >"$REDASH_DIR/redash-secrets.env"
	echo "init-secrets: generated a cookie secret and a data-source secret key"
fi

for dir in "$REDASH_DIR" "$FRONTEND_DIR" "$SERVICE_DIR"; do
	chown -R "$OWNER_UID" "$dir"
	chmod 700 "$dir"
	for env_file in "$dir"/*.env; do
		if [ -f "$env_file" ]; then
			chmod 600 "$env_file"
		fi
	done
done
echo "init-secrets: done"
