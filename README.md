<p align="center">
  <img src="assets/locamap-logo-1024.png" alt="Locamap" width="300">
</p>

<p align="center">
  Carte interactive pour choisir où louer en Île-de-France, hors Paris :<br>
  loyers, temps de trajet, chances de trouver un logement et cadre de vie.
</p>

<p align="center">
  <a href="GUIDE.md">Prise en main</a> ·
  <a href="FONCTIONNALITES.md">Fonctionnalités</a> ·
  <a href="DOCUMENTATION.md">Calculs et sources</a> ·
  <a href="TECHNIQUE.md">Guide technique</a> ·
  <a href="DEPLOIEMENT.md">Déploiement</a>
</p>

![Carte des loyers autour de La Défense](public/captures/accueil.webp)

## Documentation

| Document | Ce qu'on y trouve |
|---|---|
| **[Prise en main](GUIDE.md)** | utiliser Locamap étape par étape, avec des captures |
| **[Fonctionnalités](FONCTIONNALITES.md)** | la liste complète, et où trouver chaque fonction |
| **[Calculs et sources](DOCUMENTATION.md)** | comment chaque résultat est obtenu, d'où viennent les données, leurs limites |
| **[Guide technique](TECHNIQUE.md)** | installation, organisation du code, données, tests et dépannage |
| **[Déploiement](DEPLOIEMENT.md)** | mettre le site en ligne avec Docker ou Kubernetes |

Ces pages se lisent aussi dans le site, avec l'icône de livre.

## Ce que fait Locamap

- **Loyers :** le prix au m² des 1 265 communes, pour un F2, F3 ou F4.
- **Trajets :** le temps vers un ou deux lieux de travail, en transports, vélo + train, vélo ou voiture.
- **Bons compromis :** des réglages prêts à appliquer entre loyer, trajet et surface.
- **Rareté :** les villes où le logement cherché est introuvable, et celles où il y a du choix.
- **Fiabilité du trajet :** fréquence, retards, itinéraire de secours et dernier retour.
- **Analyse d'une adresse :** marche, services, bruit, air, chaleur et relief.
- **Suivi :** favoris, comparateur, annonces et import d'e-mails d'alerte.

| Temps de trajet | Rareté des logements |
|---|---|
| ![Carte des trajets](public/captures/trajet.webp) | ![Carte de la rareté](public/captures/rarete.webp) |
| **Bons compromis** | **Mode sombre** |
| ![Bons compromis](public/captures/compromis.webp) | ![Mode sombre](public/captures/sombre.webp) |

<p align="center"><img src="public/captures/mobile.webp" alt="Locamap sur mobile" width="260"></p>

## Installer

Il faut [Node.js](https://nodejs.org/) 22.12 ou plus récent.

```bash
git clone https://github.com/MrP1xel/LocaMap.git
cd LocaMap
npm install
npm start
```

Ouvre ensuite http://localhost:5173. Les données sont dans le dépôt, donc rien d'autre n'est à télécharger.

| Commande | Effet |
|---|---|
| `npm start` | construit et lance la version optimisée |
| `npm run dev` | lance le site pour modifier le code (même adresse, un seul des deux à la fois) |
| `npm test` | lance les tests |
| `npm run data` | retélécharge et régénère les données (environ 3 min, 500 Mo dans `.data-cache`) |

`npm run data` demande aussi Python 3 avec numpy. Les horaires couvrent environ un mois : relance la commande de temps en temps.

Avec Docker, sans installer Node.js :

```bash
docker build -t locamap:1.0.0 . && docker run -d --name locamap -p 8088:8080 locamap:1.0.0
```

Le site est alors sur http://localhost:8088. Les réglages conseillés et Kubernetes sont dans [Déploiement](DEPLOIEMENT.md).

## Limites

- **Pas d'annonces en direct.** Locamap ouvre Bien'ici, Leboncoin et SeLoger avec des filtres, sans rien collecter.
- **Loyers :** moyennes officielles 2025, charges comprises, non meublé. F3 et F4 partagent le même prix au m².
- **Rareté :** estimation tirée du recensement 2023 et des loyers.
- **Trajets :** horaires officiels d'un mardi. La voiture ne tient pas compte des embouteillages.

## Vie privée

Réglages, revenus, favoris et annonces restent dans le navigateur. Quelques services reçoivent une adresse ou une position quand c'est nécessaire :
IGN pour les adresses et la voiture, la Région Île-de-France et OpenStreetMap pour l'analyse d'une adresse. Le détail est dans la [documentation](DOCUMENTATION.md#9-vie-privée).

## Données

ANIL, Île-de-France Mobilités, IGN, Insee, Institut Paris Region, SSMSI, Arcep, Ademe, DGAC, Bruitparif, Airparif, SNCF, ministère des Sports et loyerconforme.com.
Fond de carte : OpenFreeMap, © OpenMapTiles, données © les contributeurs d'OpenStreetMap. Les liens vers chaque source sont dans la [documentation](DOCUMENTATION.md#8-sources).
Ces données restent soumises aux licences de leurs producteurs.
