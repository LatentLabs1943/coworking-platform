#!/bin/sh
set -eu
: "${APP_KEY:?Set a persistent APP_KEY in your hosting environment}"
: "${APP_URL:?Set the public HTTPS APP_URL}"
: "${DB_URL:?Set your persistent database connection URL}"
php artisan migrate --force
php artisan config:cache
php artisan view:cache
REVERB_AUTOSTART=false
if [ "${COWORKING_REALTIME_ENABLED:-false}" = "true" ]; then
    : "${REVERB_APP_ID:?Set the dedicated Reverb app identifier}"
    : "${REVERB_APP_KEY:?Set the dedicated Reverb public app key}"
    : "${REVERB_APP_SECRET:?Set the dedicated Reverb signing secret}"
    REVERB_AUTOSTART=true
fi
export REVERB_AUTOSTART
exec /usr/bin/supervisord -c /etc/supervisor/coworking.conf
