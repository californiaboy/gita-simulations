#!/usr/bin/env bash
# Sobe a versão do projeto: atualiza VERSION e o marcador BUILD das páginas.
# Uso:  ./bump-version.sh 2
set -euo pipefail
NEW="${1:?informe o número da versão, ex.: ./bump-version.sh 2}"
OLD="$(cat VERSION)"
echo "$NEW" > VERSION
for f in public/*.html; do
  sed -i "s/data-build>BUILD ${OLD}</data-build>BUILD ${NEW}</" "$f"
done
sed -i "s/^SITE_VERSION = \"${OLD}\"/SITE_VERSION = \"${NEW}\"/" wrangler.toml
echo "versão $OLD → $NEW aplicada em VERSION, wrangler.toml e public/*.html"
echo "falta: acrescentar a entrada da v$NEW em docs/00-HISTORICO.md"
