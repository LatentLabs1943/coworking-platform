FROM node:22-bookworm-slim AS frontend
WORKDIR /frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM php:8.4-apache
RUN apt-get update && apt-get install -y --no-install-recommends libicu-dev libzip-dev libonig-dev libpq-dev unzip nginx supervisor \
    && docker-php-ext-install intl mbstring pdo_pgsql pdo_mysql zip opcache pcntl \
    && rm -rf /var/lib/apt/lists/* \
    && a2enmod rewrite headers
COPY --from=composer:2 /usr/bin/composer /usr/local/bin/composer
WORKDIR /var/www/html
COPY . .
COPY --from=frontend /public/spa ./public/spa
COPY scripts/nginx.conf /etc/nginx/nginx.conf
COPY scripts/supervisord.conf /etc/supervisor/coworking.conf
ENV APP_ENV=production APP_DEBUG=false LOG_CHANNEL=stderr SESSION_DRIVER=database CACHE_STORE=database DB_CONNECTION=pgsql
RUN composer install --no-dev --prefer-dist --no-interaction --optimize-autoloader \
    && chown -R www-data:www-data storage bootstrap/cache \
    && sed -ri 's!/var/www/html!/var/www/html/public!g' /etc/apache2/sites-available/*.conf \
    && printf '<Directory /var/www/html/public>\nAllowOverride All\nRequire all granted\n</Directory>\n' > /etc/apache2/conf-available/coworking.conf \
    && a2enconf coworking \
    && sed -ri 's!^([[:space:]]*)CustomLog .*!\1CustomLog /dev/null common!' /etc/apache2/sites-available/000-default.conf \
    && printf 'Listen 127.0.0.1:8081\n' > /etc/apache2/ports.conf \
    && sed -ri 's!<VirtualHost \*:80>!<VirtualHost *:8081>!g' /etc/apache2/sites-available/*.conf \
    && printf '<IfModule mpm_prefork_module>\nStartServers 2\nMinSpareServers 1\nMaxSpareServers 2\nMaxRequestWorkers 6\nMaxConnectionsPerChild 500\n</IfModule>\n' > /etc/apache2/conf-enabled/worker-budget.conf \
    && nginx -t \
    && chmod +x scripts/start.sh
EXPOSE 80
CMD ["sh", "scripts/start.sh"]
