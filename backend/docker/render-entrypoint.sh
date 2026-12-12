#!/bin/sh
# Render container entrypoint for the قرارات API.
# Runs on every deploy and every container start, in this order:
#   1. cache config + routes
#   2. apply pending migrations (--force only: never fresh, never seed, never drop)
#   3. hand over to FrankenPHP
# If any step fails the container does not start, so a bad migration never
# serves traffic on a half-migrated schema.
set -e

php artisan config:cache
php artisan route:cache
php artisan migrate --force --no-interaction

exec frankenphp run --config /etc/frankenphp/Caddyfile
