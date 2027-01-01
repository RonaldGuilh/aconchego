#!/usr/bin/env bash
# Gera a prévia web em modo demonstração, com caminhos relativos (abre em qualquer pasta).
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf dist-preview
EXPO_PUBLIC_DEMO=1 npx expo export -p web --output-dir dist-preview --clear
python3 - <<'PY'
import re
p = 'dist-preview/index.html'
s = open(p).read()
s = s.replace('<html lang="en">', '<html lang="pt-BR">')
s = re.sub(r'(src|href)="/', r'\1="./', s)
s = s.replace('<title>Aconchego</title>', '<title>Aconchego Fase 1</title>\n    <meta name="claude:search" content="Prévia do app Aconchego, um álbum de família privado para fotos de bebês. Permite entrar com código, criar a família, cadastrar filhos, enviar fotos em lote e vê-las organizadas por dia e mês com a idade do bebê. Visual acolhedor em rosa e coral, com abas de Início, Linha do tempo, Adicionar, Calendário e Família.">')
open(p, 'w').write(s)
PY
rm -rf dist-preview/assets dist-preview/metadata.json dist-preview/favicon.ico
# nomes começando com "_" são reservados em alguns hospedeiros: move o pacote para js/
mkdir -p dist-preview/js
for f in dist-preview/_expo/static/js/web/*.js; do mv "$f" dist-preview/js/; done
rm -rf dist-preview/_expo
sed -i -E 's#\./_expo/static/js/web/#./js/#; s#<link rel="icon"[^>]*>##' dist-preview/index.html
echo "Prévia gerada em dist-preview/"
