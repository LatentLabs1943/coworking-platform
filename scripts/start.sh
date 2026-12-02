#!/bin/sh
set -eu
: "${APP_KEY:?Set a persistent APP_KEY in your hosting environment}"
: "${APP_URL:?Set the public HTTPS APP_URL}"
: "${DB_URL:?Set your persistent database connection URL}"
php artisan migrate --force
php artisan config:cache
php artisan view:cache
exec apache2-foreground
