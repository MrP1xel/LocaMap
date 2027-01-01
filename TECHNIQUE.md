# Guide technique de Locamap

Comment le projet est construit, d'où viennent ses fichiers et comment le modifier.
Pour les calculs vus par l'utilisateur et les sources, voir la [documentation](DOCUMENTATION.md).

## Vue d'ensemble

Locamap est un site statique, sans serveur ni base de données. Trois parties se suivent :

1. **Préparation :** des scripts téléchargent les données publiques et les réduisent en fichiers compacts dans `public/data`.
2. **Calcul :** le navigateur charge ces fichiers et calcule les trajets en arrière-plan, dans un Web Worker.
3. **Affichage :** l'interface colore la carte et la liste selon les réglages.

| Outil | Usage |
|---|---|
| [Vite](https://vite.dev/) | serveur de développement et construction |
| [MapLibre GL](https://maplibre.org/) | carte |
| [Lucide](https://lucide.dev/) | icônes |
| [marked](https://marked.js.org/) | affichage des pages de documentation |
| [mapshaper](https://github.com/mbloch/mapshaper) | simplification des contours |
| Python 3 et numpy | préparation des données |

Le code du site est en JavaScript, sans framework.

## Installer et lancer

Il faut Node.js 22.12 ou plus récent.

```bash
git clone https://github.com/MrP1xel/LocaMap.git
cd LocaMap
npm install
npm start
```

| Commande | Effet |
|---|---|
| `npm start` | construit le site et le lance sur http://localhost:5173 |
| `npm run dev` | même adresse, avec rechargement à chaque modification |
| `npm run build` | construit le site dans `dist` |
| `npm test` | lance les tests |
| `npm run data` | retélécharge et régénère toutes les données |

`npm start` et `npm run dev` utilisent le même port : un seul des deux à la fois.

**Mettre en ligne.** Le contenu de `dist` se dépose sur n'importe quel hébergement de fichiers. Le site doit être à la racine du domaine, car les adresses des données commencent par `/data`. Pour Docker et Kubernetes, voir [Déploiement](DEPLOIEMENT.md).

## Organisation du code

| Fichier | Rôle |
|---|---|
| `index.html`, `src/style.css` | page principale et styles |
| `src/main.js` | état, réglages, carte, liste, fiches et fenêtres |
| `src/model.js` | règles sans interface : budget, compromis, trouvabilité, annonces, lien de partage, CSV |
| `src/transit.js` | moteur de trajets : temps, itinéraires, fréquences et fiabilité |
| `src/worker.js` | exécute le moteur en arrière-plan et appelle l'IGN pour la voiture |
| `src/address.js` | analyse d'une adresse |
| `src/scales.js` | cartes thématiques et couleurs, en clair et en sombre |
| `documentation.html`, `src/doc.js`, `src/doc.css` | pages d'aide, générées depuis les fichiers `.md` |
| `scripts/` | préparation des données |
| `test/` | tests |
| `Dockerfile`, `compose.yaml`, `deploy/` | conteneur et fichiers Kubernetes |

## Calcul des trajets

- **Grille :** la région est découpée en 389 × 312 carrés d'environ 400 m.
- **Horaires :** ils sont stockés comme une liste de tronçons entre deux arrêts, triés par heure.
- **Méthode :** le moteur parcourt cette liste une fois, à rebours depuis le lieu de travail. Il obtient ainsi le temps depuis tous les arrêts à la fois (algorithme *Connection Scan*). La marche relie ensuite les arrêts aux carrés.
- **Retour du soir :** les horaires sont enregistrés en temps inversé, ce qui permet d'utiliser le même parcours.
- **Voiture :** huit zones de 10 à 90 min sont demandées à l'IGN, puis le temps est interpolé entre elles. Les appels sont espacés de 260 ms, car l'IGN limite leur nombre.
- **Mémoire :** les 16 derniers résultats sont gardés, donc revenir à un réglage est immédiat.

## Fichiers de données

Ils sont dans `public/data`, produits par `npm run data`.

| Fichier | Contenu | Script |
|---|---|---|
| `communes.geojson` | contours, population et loyers | `build_communes.py` |
| `departements.geojson` | contours des départements | mapshaper |
| `grid.json`, `grid.bin` | grille et commune de chaque carré | `build_communes.py` |
| `network.json` | arrêts, lignes et jour des horaires | `build_network.py` |
| `network-am.bin.gz`, `network-pm.bin.gz` | horaires du matin et du soir, un mardi | `build_network.py` |
| `network-nt.bin.gz`, `network-ns.bin.gz` | fin de soirée du mardi et du samedi | `build_network.py` |
| `freq.bin.gz` | passages du mardi, du samedi et du dimanche | `build_network.py` |
| `quality.json` | cadre de vie, historique et encadrement des loyers | `build_quality.py` |
| `lines.geojson`, `stations.json` | tracé des lignes et gares | `build_quality.py` |
| `market.json` | logements loués et emménagements par commune | `build_market.py` |
| `places.json` | services, parkings vélo et ponctualité | `build_places.py` |
| `airnoise.bin.gz` | air et bruit, par carré de 25 m | `build_places.py` |

## Mettre à jour les données

```bash
npm run data
```

Il faut Python 3 avec numpy, et environ 500 Mo libres pour les fichiers téléchargés dans `.data-cache`. Compte environ trois minutes.

- **Quand :** à peu près une fois par mois, car les horaires publiés couvrent environ 30 jours.
- **Choisir le jour des horaires :** `npm run data -- 2027-01-19`. Sans date, le mardi le mieux desservi est pris.
- **Nouvelle année des loyers, du bruit ou du recensement :** changer l'adresse du fichier dans `scripts/fetch-data.sh`.
- **Tarif du Navigo :** constante `NAVIGO` dans `src/model.js`.

## Modifier le projet

- **Ajouter une carte :** ajouter une entrée à `LAYERS` dans `src/scales.js`, avec son nom, son unité, son échelle et sa valeur. Elle apparaît dans « Autres cartes ».
- **Ajouter un réglage :** lui donner une valeur par défaut dans `DEFAULTS`, dans `src/model.js`. La fonction `restore` relit les anciens réglages enregistrés.
- **Corriger un lien d'annonces :** fonction `adLinks` dans `src/main.js`.
- **Modifier l'aide :** changer le fichier `.md` concerné, la page du site suit.

Les réglages sont enregistrés dans le navigateur sous la clé `perimetre`, l'ancien nom du site. La changer ferait perdre les réglages existants.

## Tests

```bash
npm test
```

- `test/model.test.js` : budget, annonces, e-mails, partage, compromis, trouvabilité et adresse.
- `test/transit.test.js` : temps plausibles, itinéraires, correspondances, vélo et fiabilité, sur les vraies données.

Les tests des trajets lisent `public/data` : ils vérifient aussi une mise à jour des données.

## En cas de problème

| Problème | Solution |
|---|---|
| Le port 5173 est déjà utilisé | arrêter l'autre serveur avec `Ctrl+C` |
| Le mode voiture ne répond pas | le service de l'IGN est saturé ou coupé : réessayer plus tard |
| « Donnée indisponible » dans l'analyse d'une adresse | un service en ligne n'a pas répondu : « Refaire l'analyse » |
| Un site d'annonces affiche une erreur | son adresse a changé : corriger `adLinks` |
| `npm run data` échoue sur un fichier | le nom du fichier est affiché : son adresse a sans doute changé dans `scripts/fetch-data.sh` |
