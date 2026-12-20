#!/bin/sh
# Starts Bugsink as its image does (its CMD, which infra/docker/check.sh compares this with), with
# two web workers where the image would take one per CPU, beside its background workers and the
# daily retention (docs/adr/0192-track-errors-with-bugsink-in-the-cluster.md).
set -eu

# Mail goes out as the API's does (apps/api/src/modules/mail/smtp.ts): TLS from the first byte on
# 465 and 2465, required STARTTLS on any other port, and none without a user, as to Dev's catcher
case "$EMAIL_PORT" in
  465 | 2465)
    EMAIL_USE_SSL=true
    EMAIL_USE_TLS=false
    ;;
  *)
    EMAIL_USE_SSL=false
    if [ -n "${EMAIL_HOST_USER:-}" ]; then EMAIL_USE_TLS=true; else EMAIL_USE_TLS=false; fi
    ;;
esac
export EMAIL_USE_SSL EMAIL_USE_TLS

exec monofy bugsink-show-version '&&' \
  bugsink-manage check --deploy --fail-level WARNING '&&' \
  bugsink-manage migrate snappea --database=snappea '&&' \
  bugsink-manage migrate '&&' \
  bugsink-manage prestart '&&' \
  gunicorn --config gunicorn.docker.conf.py --bind="0.0.0.0:${PORT:-8000}" --workers=2 \
  --access-logfile - bugsink.wsgi \
  '|||' bugsink-runsnappea '|||' sh /opos/retention.sh
