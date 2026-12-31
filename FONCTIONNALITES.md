# Fonctionnalités de Locamap

Tout ce que le dashboard sait faire, et où le trouver.
Pour les calculs et les sources, voir la [documentation](DOCUMENTATION.md).

## Trajets

*Où : en haut de l'onglet Recherche*

| Fonction | À quoi ça sert |
|---|---|
| **Lieu de travail** | taper une adresse ou cliquer sur la carte pour calculer les trajets de toute la région |
| **Deuxième lieu de travail** | chercher à deux, chacun avec son moyen de transport ; le trajet le plus long compte |
| **Transports** | temps de porte à porte selon les horaires officiels, marche comprise |
| **Vélo + train** | rejoindre la gare à vélo, puis prendre le train |
| **Vélo** | trajet entièrement à vélo, estimé |
| **Voiture** | trajet en voiture, hors embouteillages |
| **Aller ou retour** | calculer le trajet du matin ou celui du soir |
| **Heure** | arrivée entre 7 h et 10 h, ou départ entre 16 h 30 et 20 h |
| **Correspondances** | sans limite, deux ou une au maximum, ou trajet direct |

## Fiabilité du trajet

*Où : fiche d'une ville et analyse d'une adresse, en transports*

| Fonction | À quoi ça sert |
|---|---|
| **Fréquence** | un départ toutes les combien de minutes en pointe, en journée, le soir, le samedi et le dimanche |
| **Mauvais jours** | la durée à ne pas dépasser 8 et 9 jours sur 10, simulée |
| **Correspondance ratée** | les minutes perdues si tu manques un train |
| **Itinéraire de secours** | le trajet sans ta ligne principale |
| **Dernier retour** | l'heure du dernier départ du travail, en semaine et le samedi |
| **Trains à l'heure** | la ponctualité des RER et Transilien, sur un an et le pire mois |

## Trouvabilité

*Où : fiche d'une ville, séparée du score*

| Fonction | À quoi ça sert |
|---|---|
| **Logements par mois** | estimer combien se libèrent avec ton type, ta surface et ton budget |
| **Part sous ton loyer maximum** | savoir si ton budget suit dans cette ville |
| **Grand F2 ou petit F3** | voir lequel des deux est le plus courant |
| **Tes annonces suivies** | nombre récent, baisses de prix et délai avant retrait |

## Logement et budget

*Où : onglet Recherche, partie Logement et volet Budget réel*

| Fonction | À quoi ça sert |
|---|---|
| **F2, F3 ou F4** | choisir le type d'appartement |
| **Surface automatique** | garder une ville dès qu'un logement de taille correcte rentre dans le budget |
| **Surface** | imposer sa propre taille, de 25 à 120 m² |
| **Loyer maximum** | écarter les villes trop chères |
| **Trajet maximum** | écarter les villes trop éloignées |
| **Budget réel** | obtenir un loyer conseillé, soit un tiers des revenus, et l'appliquer en un clic |
| **Coût du trajet** | compter le Navigo, avec la part remboursée, ou la voiture au kilomètre |

## Bons compromis

![Bons compromis](public/captures/compromis.webp)

*Où : bouton « Trouver les bons compromis »*

| Fonction | À quoi ça sert |
|---|---|
| **Réglages conseillés** | jusqu'à quatre profils prêts à appliquer : équilibré, trajet court, loyer bas, plus d'espace |
| **Limites** | choisir la taille, le loyer et le trajet à ne pas dépasser |
| **Tableau d'ajustement** | voir combien de villes s'ouvrent en changeant un peu le loyer ou le trajet |
| **Compromis de chaque ville** | voir le logement le plus équilibré, avec un score sur 100 |

## Comparer F2 et F3

*Où : bouton « Voir où un F3 est plus avantageux »*

| Fonction | À quoi ça sert |
|---|---|
| **Écart de prix au m²** | savoir de combien le m² est moins cher en F3 qu'en F2 dans chaque ville |
| **Surcoût par mois** | savoir ce que coûte en plus un F3 de 62 m² par rapport à un F2 de 42 m² |
| **Classement et carte** | repérer les villes où le F3 est le plus avantageux |

## Critères de secteur

*Où : onglet Recherche, volet Critères de secteur*

| Critère | Villes gardées |
|---|---|
| **Offre dans mon budget** | celles où assez de logements se libèrent chaque mois |
| **Départs en pointe** | celles où un départ passe assez souvent |
| **Gare sur la ligne** | celles qui ont une gare sur la ligne choisie |
| **Commerces, écoles et santé** | celles qui atteignent le score minimum choisi |
| **Zones inondables** | 10 % du territoire concerné au plus |
| **Bruit des avions** | 10 % du territoire concerné au plus |
| **Cumul de nuisances** | 50 % du territoire très exposé au plus |
| **Fibre** | 90 % des locaux raccordables au moins |
| **Loyers encadrés** | celles où les loyers sont encadrés |

## Cartes

![Carte de la rareté des F2 à 1 000 euros maximum](public/captures/rarete.webp)

*Où : barre en haut de la carte*

| Carte | Ce qu'elle montre |
|---|---|
| **Loyers** | le prix au m² de chaque ville |
| **Trajet** | le temps vers le travail, secteur par secteur |
| **Superposés** | le loyer, voilé quand le trajet s'allonge |
| **Rareté** | où ton logement est presque introuvable, rare ou facile à trouver, en quatre couleurs |
| **Meilleurs compromis** | le score de chaque ville |
| **Attente entre deux départs** | la fréquence en pointe, sur le tronçon le moins desservi |
| **Avantage du F3** | l'écart de prix au m² avec le F2 |
| **Évolution des loyers** | la variation entre 2022 et 2025 |
| **Commerces, écoles et santé** | un score sur 100 |
| **Espaces verts ouverts** | la surface par habitant |
| **Cumul de nuisances** | la part du territoire très exposée |
| **Bruit des avions** | la part du territoire concernée |
| **Zones inondables** | la part du territoire concernée |
| **Vols et violences** | le taux pour 1 000 habitants |
| **Cambriolages** | le taux pour 1 000 logements |
| **Fibre** | la part des locaux raccordables |
| **Passoires thermiques** | la part des appartements classés F ou G |

Sur toutes les cartes :

- **Lignes :** afficher les RER, trains, métros, trams et leurs gares.
- **Survol :** voir le nom et les chiffres d'une ville.
- **Clic :** ouvrir la fiche de la ville.
- **Opacité :** rendre les couleurs plus ou moins transparentes.

## Liste des villes

*Où : en bas de l'onglet Recherche*

- **Filtrage :** seules les villes qui respectent tous les réglages apparaissent, avec leur nombre.
- **Huit tris :** loyer, trajet et surface ; loyer et trajet ; loyer ; trajet ; coût total ; le plus facile à trouver ; F3 le plus avantageux ; nom.

## Fiche d'une ville

![Fiche de Sartrouville](public/captures/fiche.webp)

*Où : clic sur une ville, dans la liste ou sur la carte*

| Élément | Ce qu'on y trouve |
|---|---|
| **Loyer estimé** | le montant par mois, l'écart avec la région et la fourchette |
| **Trajet** | le temps moyen et un itinéraire réel, étape par étape |
| **Coût total** | le loyer et le trajet additionnés, et la part des revenus |
| **Bon compromis** | le logement le plus équilibré dans cette ville |
| **Trouvabilité** | les chances d'y trouver ton logement |
| **Fiabilité du trajet** | fréquences, mauvais jours, secours et dernier retour |
| **F3 plutôt que F2** | l'écart au m² et le surcoût |
| **Liens vers les annonces** | Bien'ici, Leboncoin et SeLoger, déjà filtrés ; sur SeLoger, le loyer maximum est à remettre |
| **Cadre de vie** | toutes les données des cartes pour cette ville |
| **Loyers encadrés** | le plafond légal, si la ville est concernée |

## Favoris

![Comparateur de favoris](public/captures/comparateur.webp)

*Où : le cœur, puis l'onglet Favoris*

- **Garder une ville :** depuis la liste ou sa fiche.
- **Comparateur :** mettre les favoris côte à côte, avec la meilleure valeur de chaque ligne surlignée.

## Suivi d'annonces

![Annonces suivies, exemples fictifs](public/captures/annonces.webp)

*Où : onglet Annonces*

| Fonction | À quoi ça sert |
|---|---|
| **Ajouter une annonce** | enregistrer le lien, le loyer, la surface, la ville, l'adresse et des notes |
| **Avis sur le prix** | savoir si l'annonce est sous, dans ou au-dessus de la moyenne du secteur |
| **Suivi du prix et de la durée** | voir depuis quand tu suis l'annonce et si son loyer a baissé |
| **Elle n'est plus en ligne** | noter son retrait, pour savoir à quelle vitesse les annonces partent |
| **Plafond légal** | le voir pour les villes à loyers encadrés |
| **Statut** | à contacter, contacté, visite prévue, dossier envoyé, refusé |
| **Filtre, modification, suppression** | tenir la liste à jour |
| **Annonces sur la carte** | les situer, sauf celles qui sont refusées |
| **Import d'un e-mail d'alerte** | ajouter plusieurs annonces d'un coup, après vérification |

## Analyse d'une adresse

![Analyse d'une adresse](public/captures/adresse.webp)

*Où : onglet Annonces, « Analyser l'adresse » sur une annonce ou « Tester une adresse »*

| Fonction | À quoi ça sert |
|---|---|
| **Gare** | temps de marche réel jusqu'à la plus proche |
| **Services à pied** | boulangerie, supermarché, médecin, pharmacie, salle de sport et piscine |
| **Bruit, air et chaleur** | l'exposition à cet endroit précis |
| **Chemin vers la gare** | relief, éclairage et confort à vélo |
| **Parking vélo** | places sécurisées et libres à la gare |
| **Trajet** | temps et fiabilité depuis l'adresse exacte |

## Partage et affichage

*Où : icônes en haut à gauche*

| Fonction | À quoi ça sert |
|---|---|
| **Documentation** | lire cette liste et le détail des calculs |
| **Lien de partage** | copier la recherche, sans les revenus ni les annonces |
| **Export CSV** | ouvrir la liste dans un tableur |
| **Mode sombre** | changer l'apparence du site et de la carte |
| **Version mobile** | utiliser le site sur un petit écran |
| **Sauvegarde automatique** | retrouver réglages, favoris et annonces dans le même navigateur |

## Ce que le dashboard ne fait pas

- **Chercher les annonces tout seul :** il ouvre les sites, et tu ajoutes celles qui t'intéressent.
- **Compter les annonces en ligne :** la trouvabilité est une estimation, pas un relevé des sites.
- **Prévoir les suppressions de trains :** aucun chiffre à part n'est publié.
- **Lire ta messagerie :** tu importes toi-même les e-mails d'alerte.
- **Chercher dans Paris :** la ville est exclue, mais ton lieu de travail peut s'y trouver.
- **Distinguer F3 et F4 au m² :** la source officielle leur donne le même prix.
