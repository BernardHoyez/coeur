# Cœur 🎄

PWA de Noël : un cœur en 3D tracé à partir de son équation

    (x² + 9/4·y² + z² − 1)³ − x²z³ − 9/80·y²z³ = 0

- **Construction de la courbe** : la surface implicite est extraite par « marching tetrahedra » (heart.js), puis dessinée en WebGL (three.js 0.160, vendorisé → fonctionne hors-ligne).
- **Rotation au doigt** : un doigt = rotation (avec inertie), deux doigts = zoom, double-tap = remise à zéro.
- Boutons : surface / nuage de points, battement, reconstruction animée.
- Service worker « brise-cache » (`CACHE_NAME` à incrémenter à chaque livraison).

## Déploiement sur GitHub Pages

1. Créer un dépôt `coeur` sur GitHub (public).
2. Y déposer **le contenu** de ce dossier à la racine du dépôt (index.html, sw.js, manifest.json… directement à la racine).
3. Settings → Pages → Source : *Deploy from a branch* → `main` / `(root)`.
4. L'application sera disponible sur https://BernardHoyez.github.io/coeur/

En ligne de commande :

    git init && git add . && git commit -m "Cœur v1"
    git branch -M main
    git remote add origin https://github.com/BernardHoyez/coeur.git
    git push -u origin main

## Mise à jour

Modifier un fichier statique ⇒ incrémenter `CACHE_NAME` dans `sw.js` (`coeur-cache-v2`, …).
