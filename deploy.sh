#!/bin/sh
# Déploie Biscaye sur GitHub Pages (branche gh-pages alimentée par dist/).
# Usage : sh deploy.sh   (jeton dans /root/.git-credentials)
set -e
cd "$(dirname "$0")"
TOK=$(python3 -c "import re;s=open('/root/.git-credentials').read();m=re.search(r'://([^:@]+):([^@]+)@github.com',s);print(m.group(2))")
OWNER=tetedail31
REPO=biscaye-surf
SITE="index.html manifest.webmanifest sw.js icon-192.png icon-512.png"
HDR="AUTHORIZATION: basic $(printf 'x-access-token:%s' "$TOK" | base64 -w0)"

rm -rf dist && mkdir dist
for f in $SITE; do cp "$f" dist/; done
cp README.md dist/

git add -A
git commit -m "deploy: $(date -u +%Y-%m-%dT%H:%MZ)" || true
git tag "deploy-$(date +%Y%m%d-%H%M)" || true

# dépôt distant (créé par l'API s'il manque ; 422 = existe déjà)
curl -sS -o /dev/null -w "repo create: %{http_code}\n" -X POST \
  -H "Authorization: token $TOK" -H "Accept: application/vnd.github+json" \
  https://api.github.com/user/repos -d "{\"name\":\"$REPO\",\"description\":\"Biscaye — prévi surf côte basque & Landes (app mono-fichier)\",\"private\":false}"

git remote remove origin 2>/dev/null || true
git remote add origin "https://github.com/$OWNER/$REPO.git"
git -c http.extraheader="$HDR" push -f origin main

# branche gh-pages : dépôt temporaire qui ne contient que le site
rm -rf dist/.git
( cd dist && git init -q -b gh-pages && git add -A && \
  git -c user.name=Biscaye -c user.email=deploy@local commit -q -m "site $(date -u +%Y-%m-%dT%H:%MZ)" && \
  git -c http.extraheader="$HDR" push -q -f "https://github.com/$OWNER/$REPO.git" gh-pages )

echo "Attente du build Pages…"
for i in $(seq 1 30); do
  code=$(curl -sS -o /dev/null -w '%{http_code}' "https://$OWNER.github.io/$REPO/?v=$(date +%s)")
  if [ "$code" = "200" ]; then echo "en ligne: https://$OWNER.github.io/$REPO/"; break; fi
  sleep 15
done
curl -sS "https://$OWNER.github.io/$REPO/?v=$(date +%s)" | grep -c 'Biscaye' | sed 's/^/occurrences de Biscaye: /'
