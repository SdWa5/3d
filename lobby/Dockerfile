# The server of the open lobby. The server of SdWa5 builds it from one commit of this repository.
FROM composer:2@sha256:e9b7acaf51666397cca0df2e570b7e1bf01a3bb8154737244025b6e215baaa0e AS packages
WORKDIR /app
COPY composer.json composer.lock ./
COPY src ./src
RUN composer install --no-dev --no-interaction --no-progress --classmap-authoritative

FROM php:8.4.29-cli-alpine@sha256:c9d55046ede7de592a7af08e95bad3d634c9872042ecc4dfc6c86309dc7a3f0e
RUN docker-php-ext-install pcntl
WORKDIR /app
COPY --from=packages /app/vendor ./vendor
COPY src ./src
COPY server.php ./
USER 65534:65534
EXPOSE 8080
CMD ["php", "server.php", "start"]
