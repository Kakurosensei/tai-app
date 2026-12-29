#!/usr/bin/env bash
set -euo pipefail

cd /srv/tai-app

echo ">> Actualizando codigo desde GitHub (rama main)..."
git pull --ff-only origin main

echo ">> Reconstruyendo y reiniciando tai-app..."
docker compose up -d --build --remove-orphans

echo ">> Limpiando imagenes antiguas..."
docker image prune -f

echo ">> Estado:"
docker compose ps