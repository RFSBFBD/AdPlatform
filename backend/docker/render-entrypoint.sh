#!/bin/sh
# Render container entrypoint for the قرارات API.
# Runs on every deploy and every container start, before the server:
#   1. cache config + routes
#   2. apply pending migrations (--force only: never fresh, never seed, never drop)
#   3. exec whatever start command the platform passes (CMD, or the service's
#      Start Command from the Render dashboard)
# If a step fails the container does not start, so a bad migration never serves
# traffic on a half-migrated schema.
set -e

php artisan config:cache
php artisan route:cache
php artisan migrate --force --no-interaction

if [ "$#" -gt 0 ]; then
    exec "$@"
fi

exec frankenphp run --config /etc/frankenphp/Caddyfile
