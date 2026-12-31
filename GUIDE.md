# Prise en main de Locamap

Locamap aide à choisir où chercher une location en Île-de-France, hors Paris. Il croise le loyer, le temps de trajet et les chances de trouver un logement.
Pour la liste complète, voir les [fonctionnalités](FONCTIONNALITES.md). Pour les calculs et les sources, voir la [documentation](DOCUMENTATION.md).

## 1. Indiquer son lieu de travail

Tape une adresse en haut à gauche, ou clique sur l'épingle puis sur la carte. Les trajets de toute la région se calculent tout seuls.

![Carte des loyers avec La Défense comme lieu de travail](public/captures/accueil.webp)

- **Moyen de transport :** transports, vélo + train, vélo ou voiture.
- **À deux :** « Ajouter un deuxième lieu de travail ». Le trajet le plus long des deux compte.
- **Horaires :** aller ou retour, heure et nombre de correspondances.

## 2. Choisir le logement et le budget

Choisis F2, F3 ou F4, puis le loyer et le trajet à ne pas dépasser. Les villes qui ne conviennent pas s'estompent sur la carte et disparaissent de la liste.

Tu ne connais pas la bonne surface ? Laisse « Surface automatique » cochée. Tu ne connais pas ton budget ? Ouvre « Budget réel » et saisis tes revenus.

## 3. Trouver les bons compromis

« Trouver les bons compromis » propose des réglages prêts à appliquer. Le tableau montre combien de villes s'ouvrent si tu changes un peu le loyer ou le trajet.

![Fenêtre des bons compromis avec quatre réglages et un tableau](public/captures/compromis.webp)

## 4. Lire la carte

Les boutons en haut de la carte changent ce qu'elle montre.

**Trajet :** plus c'est foncé, plus le travail est proche.

![Carte des temps de trajet vers La Défense](public/captures/trajet.webp)

**Rareté :** en rouge, ton logement est presque introuvable ; en bleu foncé, il y a beaucoup de choix.

![Carte de la rareté des F2 à 1 000 euros maximum](public/captures/rarete.webp)

« Superposés » réunit le loyer et le trajet. « Autres cartes » ajoute les commerces, le bruit, les zones inondables, la fibre et d'autres critères.

## 5. Ouvrir la fiche d'une ville

Clique sur une ville, dans la liste ou sur la carte. La fiche réunit le loyer estimé, la trouvabilité, l'itinéraire, le cadre de vie et les liens vers les sites d'annonces.

![Fiche de Sartrouville avec la trouvabilité et l'itinéraire](public/captures/fiche.webp)

Plus bas, la fiabilité du trajet indique la fréquence, les mauvais jours, l'itinéraire de secours et le dernier retour.

![Fiabilité du trajet depuis Sartrouville](public/captures/fiabilite.webp)

## 6. Comparer ses favoris

Clique sur le cœur d'une ville, puis ouvre l'onglet Favoris et « Comparer ». La meilleure valeur de chaque ligne est surlignée.

![Comparateur de trois villes](public/captures/comparateur.webp)

## 7. Suivre des annonces

Dans l'onglet Annonces, ajoute une annonce à la main ou importe un e-mail d'alerte. Tu vois si son prix est au-dessus ou en dessous du secteur, et tu suis son statut.

![Liste d'annonces suivies, avec des exemples fictifs](public/captures/annonces.webp)

*Les annonces de cette capture sont fictives.*

## 8. Analyser une adresse

« Analyser l'adresse » ou « Tester une adresse » vérifie le quartier : marche jusqu'à la gare, services à pied, bruit, air, chaleur et trajet exact.

![Analyse de l'adresse de la mairie de Houilles](public/captures/adresse.webp)

## 9. Partager et retrouver sa recherche

Les icônes à côté du logo ouvrent cette aide, copient un lien, exportent la liste et changent le thème.

Tes réglages, favoris et annonces restent dans ton navigateur. Garde le même pour les retrouver.

![Locamap en mode sombre](public/captures/sombre.webp)

## À garder en tête

- **Loyers :** ce sont des moyennes officielles par commune, pas des annonces en direct.
- **Rareté :** c'est une estimation tirée du recensement et des loyers.
- **Horaires :** ils couvrent environ un mois. Relance `npm run data` de temps en temps.
