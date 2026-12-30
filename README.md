# Biscaye — prévi surf côte basque & côte landaise

Application web mono-fichier (`index.html`) qui dit quand surfer entre Hendaye et Mimizan :
verdict en un mot par spot (Flat, Nul, Moyen, Bon, Très bon, Epic), taille des vagues au bord,
houle, vent, météo et marée, heure par heure sur 10 jours.

Application **originale** : le modèle éditorial (verdict en un mot, bulles sur la carte, « pour toi »)
s'inspire de ce que propose Barrel (barrelsurf.app) — aucun code, texte, visuel ni jeu de données de
Barrel n'est repris.

## Données

- Houle, période, direction, clapot, température de l'eau, niveau marin : Open-Meteo Marine API (CC BY 4.0).
- Météo et vent : Open-Meteo Forecast API (CC BY 4.0), lever/coucher du soleil inclus.
- Fond de carte : Esri World Dark Gray (Esri, HERE, Garmin, © OpenStreetMap contributors), Leaflet 1.9.4 via unpkg.
- Marée : niveau marin Open-Meteo, extrema approchés par interpolation parabolique (≈ 5 min d'écart
  avec le SHOM le 30/12/2026 sur Biarritz : BM 02h45/15h25, PM 09h16/21h54). La référence officielle reste le SHOM.
- Cache local 45 min (`localStorage`), hors-ligne partiel via service worker pour la coquille.

## Modèle de verdict

Six niveaux : Flat (moins de 30 cm au bord), Nul < 32, Moyen < 50, Bon < 68, Très bon < 86, Epic ≥ 86
(score 0–100). « Flat » veut dire mer plate, jamais tempête : une grosse mer ventée tombe en « Nul ».

Score = 100 × (taille^0,30 × direction^0,60 × période^0,35)^1,8 × vent × marée, avec

- taille : plage idéale par spot, courbe en cloche, décroissance au-delà du plafond `hard` ;
- direction : fenêtre de provenance de houle par spot, décroissance de 50° hors fenêtre ;
- période : plein crédit à `période mini + 2 s` ;
- vent : fenêtre de vent de terre par spot, brise < 8 km/h neutre, vent de mer pénalisé selon sa force,
  rafales au-delà de 1,5 × tolérance ;
- marée : préférence par spot (`mid` ou `all`), fraction du marnage issue du niveau marin.

Garde-fous : < 0,3 m au bord = Flat ; < 1,6 m au bord = jamais Epic ; spots débutants (niveau 0) jamais Epic.

## Vérification

```sh
python3 verify.py          # extrait le module, node --check, 19 tests unitaires (node --test)
python3 test_browser.py    # Chromium headless 390×844 : 19 cartes, marqueurs, fiche, heatmap, niveaux
```

État mesuré le 30/12/2026 : `node --check` OK, 19/19 tests, 0 erreur console, pas de débordement
horizontal en 390 px ni en 1280 px, 240 cases de heatmap et 24 lignes horaires dans la fiche.

## Limites connues

- Maille Open-Meteo marine ≈ 0,08° (≈ 8 km) : les bancs de sable du jour ne sont pas vus.
- La prévision marine s'arrête le 8 janvier à 01h : les heures suivantes sont hachurées (« n/d »), pas comptées Flat.
- Pas de coefficient de marée (non dérivable localement), pas de houle secondaire.
- Une prévision reste une estimation : regarder la mer avant d'entrer.

## Déploiement

`sh deploy.sh` : commit + tag, crée/actualise le dépôt `tetedail31/biscaye-surf`, pousse `main`
et la branche `gh-pages` (dossier `dist/`), puis vérifie l'URL publiée.
