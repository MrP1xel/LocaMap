# Documentation de Locamap

Pour chaque fonction : à quoi elle sert, comment le résultat est obtenu et d'où viennent les informations.
Pour une vue d'ensemble, voir la [liste des fonctionnalités](FONCTIONNALITES.md).
Pour débuter, voir la [prise en main](GUIDE.md). Pour l'installation et le code, voir le [guide technique](TECHNIQUE.md).

## L'essentiel

- **La plupart des données sont déjà sur ton ordinateur.** Elles viennent de fichiers publics téléchargés par `npm run data`, puis rangés dans `public/data`. Elles ne changent pas tant que tu ne relances pas cette commande.
- **Les trajets sont calculés dans ton navigateur**, à partir des horaires officiels. Seule la voiture passe par un service en ligne, celui de l'IGN. L'analyse d'une adresse en utilise aussi plusieurs.
- **Les loyers sont des estimations officielles par commune**, pas des annonces en direct.
- **Le dashboard ne récupère aucune annonce tout seul.** Il ouvre les sites d'annonces, et tu ajoutes celles que tu veux suivre.
- **Paris est exclu** des recherches, de la liste et des classements. Il reste possible d'y placer ton lieu de travail.

## Sommaire

1. [Trajets](#1-trajets)
2. [Logement et budget](#2-logement-et-budget)
3. [Carte](#3-carte)
4. [Cadre de vie](#4-cadre-de-vie)
5. [Liste et fiche d'une commune](#5-liste-et-fiche-dune-commune)
6. [Favoris et annonces](#6-favoris-et-annonces)
7. [Partage, export et affichage](#7-partage-export-et-affichage)
8. [Sources](#8-sources)
9. [Vie privée](#9-vie-privée)
10. [Mettre à jour les données](#10-mettre-à-jour-les-données)

---

## 1. Trajets

### Lieu de travail

- **Sert à** indiquer le point d'arrivée de tous les trajets, en tapant une adresse ou en cliquant sur la carte.
- **Fonctionne ainsi :** le texte tapé est envoyé au service d'adresses de l'IGN, qui propose jusqu'à six résultats en Île-de-France. Pour un clic sur la carte, le même service retrouve l'adresse la plus proche.
- **Source :** géocodage IGN, en direct.

### Deuxième lieu de travail

- **Sert à** chercher un secteur qui convient à deux personnes, chacune avec son moyen de transport.
- **Fonctionne ainsi :** les deux trajets sont calculés séparément. La carte, le filtre et le tri retiennent **le plus long des deux**.

### Transports en commun

![Temps de trajet vers La Défense](public/captures/trajet.webp)

- **Sert à** estimer le temps de porte à porte depuis n'importe quel point de la région.
- **Fonctionne ainsi :**
  - la région est découpée en carrés d'environ 400 m, et un temps est calculé pour chacun ;
  - le calcul suit les horaires prévus d'un mardi, avec attentes et correspondances ;
  - il est refait pour cinq horaires (30 et 15 min avant, à l'heure choisie, 15 et 30 min après) et garde la valeur du milieu ;
  - la marche est comptée à 4,5 km/h avec 25 % de détour, jusqu'à 20 min pour rejoindre un arrêt.
- **Source :** horaires GTFS d'Île-de-France Mobilités. Le jour utilisé est écrit au début de `public/data/network.json`.
- **Limite :** ces temps suivent l'horaire officiel, sans retards, travaux ni grèves. Voir [Fiabilité du trajet](#fiabilité-du-trajet).

### Vélo + train

- **Sert à** repérer les secteurs où la gare est trop loin à pied mais accessible à vélo.
- **Fonctionne ainsi :** même calcul que les transports, avec en plus la possibilité de rejoindre à vélo une gare ou une station de métro ou de train située à moins de 5 km. Trois minutes sont ajoutées pour garer le vélo. Le vélo reste à la gare côté domicile.
- **Source :** les mêmes horaires, plus une vitesse estimée.

### Vélo

- **Sert à** voir ce qui est accessible entièrement à vélo, jusqu'à 25 km à vol d'oiseau.
- **Fonctionne ainsi :** distance à vol d'oiseau, avec 30 % de détour et une vitesse de 15 km/h.
- **Limite :** c'est une estimation. Les pistes, le relief et les coupures (Seine, autoroutes) sont ignorés.

### Voiture

- **Sert à** voir ce qui est accessible en voiture en 1 h 30 au plus.
- **Fonctionne ainsi :** l'IGN renvoie huit zones (10, 20, 30, 40, 50, 60, 75 et 90 min) autour du travail. Le temps d'un secteur est le milieu de sa tranche, puis il est lissé.
- **Source :** isochrones IGN, en direct.
- **Limite :** sans embouteillages, donc optimiste aux heures de pointe. Le choix de l'heure n'a pas d'effet ici.

### Aller ou retour, et heure

- **Sert à** vérifier aussi le trajet du soir, ou des horaires décalés.
- **Fonctionne ainsi :** arrivée au travail entre 7 h et 10 h, ou départ du travail entre 16 h 30 et 20 h. Pour la voiture, seul le sens change.

### Correspondances

- **Sert à** limiter à un trajet direct, une ou deux correspondances.
- **Fonctionne ainsi :** le calcul est refait avec un nombre limité de véhicules. Un bus compte comme un véhicule : bus puis RER fait une correspondance.

### Temps d'une commune

Le temps affiché est la **moyenne des carrés situés à moins de 1,2 km de la mairie**. Si aucun n'est desservi, c'est la moyenne de la partie desservie de la commune. Un logement précis peut donc être nettement mieux ou moins bien placé.

### Fiabilité du trajet

![Fiabilité du trajet depuis Sartrouville](public/captures/fiabilite.webp)

- **Sert à** voir ce que vaut le trajet au quotidien, et pas seulement sur l'horaire officiel. Elle s'affiche dans la fiche d'une ville et dans l'analyse d'une adresse, en transports ou en vélo + train.

| Information | Comment elle est obtenue |
|---|---|
| **Un départ toutes les…** | départs réels des horaires sur ton tronçon, toutes lignes directes confondues : pointe, journée (10 h à 16 h), soirée (21 h à minuit), samedi et dimanche (9 h à 20 h) |
| **8 ou 9 jours sur 10** | 1 500 trajets simulés avec des retards tirés au hasard ; un véhicule manqué fait prendre le suivant |
| **Correspondance ou départ raté** | on prend le véhicule suivant et on recalcule l'arrivée ; le pire cas est affiché |
| **Sans la ligne…** | nouvel itinéraire en supprimant la ligne où tu passes le plus de temps |
| **Dernier retour** | dernier départ du travail entre 20 h 30 et 2 h 30, un mardi et un samedi, sans les Noctilien |
| **Trains à l'heure** | ponctualité publiée des RER et Transilien : moyenne sur douze mois et pire mois |

- **Dans la recherche :** le critère « Départs en pointe », la carte « Attente entre deux départs » et le comparateur retiennent le tronçon le moins fréquent. À deux, c'est la valeur la moins bonne.
- **Hypothèses :** un train est « à l'heure » avec moins de 5 min de retard. La durée des retards plus longs n'est pas publiée : le calcul ajoute en moyenne 8 min de plus pour un train et 4 min pour le reste. Pour les bus, métros et trams, il suppose 80 % de bus et 95 % de métros et trams à l'heure.
- **Limite :** les suppressions de trains ne sont pas publiées à part, donc pas affichées. Les travaux ne sont pas pris en compte.
- **Source :** horaires d'Île-de-France Mobilités, ponctualité mensuelle Transilien de la SNCF.

## 2. Logement et budget

### F2, F3 ou F4

- **Sert à** choisir le type d'appartement.
- **Fonctionne ainsi :** le F2 utilise l'indicateur officiel « 1 et 2 pièces ». Le F3 et le F4 utilisent tous deux l'indicateur « 3 pièces et plus » : **leur prix au m² est donc identique**. La taille courante est de 42, 62 ou 80 m² ; voir [Faut-il indiquer la surface ?](#faut-il-indiquer-la-surface-).
- **Source :** Carte des loyers 2025 (ANIL).

### Faut-il indiquer la surface ?

**Non, ce n'est pas obligatoire.** Trois cas :

| Ce que tu fais | Surface utilisée |
|---|---|
| Tu cliques sur « Trouver les bons compromis » | choisie par le calcul, puis réglée pour toi avec « Appliquer » |
| « Surface automatique » est cochée (réglage de départ) | adaptée à chaque ville, selon ton budget |
| Tu décoches et tu bouges le curseur « Surface » | la tienne, jusqu'à ce que tu changes de type ou appliques un compromis |

**Surface automatique.** Une ville reste dans la liste dès qu'un logement de taille correcte rentre dans ton budget :

| Type | Taille courante | Taille minimum |
|---|---|---|
| F2 | 42 m² | 35 m² |
| F3 | 62 m² | 55 m² |
| F4 | 80 m² | 75 m² |

- Si la taille courante rentre dans ton loyer maximum, c'est elle qui est utilisée.
- Sinon, le dashboard prend la plus grande surface qui y rentre. Exemple : à 23 €/m² avec 900 €, un F2 passe de 42 à 39 m².
- Si même la taille minimum dépasse ton budget, la ville est écartée.

La surface retenue s'affiche pour chaque ville. Ces tailles sont un choix du dashboard. « Appliquer » un compromis décoche l'option, car il fixe une surface précise.

### Bons compromis

![Fenêtre des bons compromis](public/captures/compromis.webp)

- **Sert à** trouver tout de suite des réglages équilibrés entre loyer, trajet et surface, sans jouer avec les curseurs. Il faut avoir indiqué un lieu de travail.
- **Réglages conseillés :** le bouton « Trouver les bons compromis » propose jusqu'à quatre profils (équilibré, trajet court, loyer bas, plus d'espace). « Appliquer » règle les curseurs, la liste et la carte. Tu peux choisir avant une taille (F2, F3, F4 ou toutes) et les limites à ne pas dépasser. Tu n'as pas de surface à saisir. Les critères de secteur actifs sont pris en compte.
- **Tableau :** il montre combien de villes s'ouvrent si tu montes ou baisses un peu le loyer et le trajet. Un clic applique la case.
- **Compromis de chaque ville :** dans la liste, la fiche, le comparateur, l'export et la carte « Meilleurs compromis ». C'est la surface qui équilibre le mieux les trois critères dans cette ville, sans dépasser le loyer maximum des curseurs. La taille peut donc être différente de celle que tu as choisie.
- **Fonctionne ainsi :**
  - le loyer, le trajet et la surface reçoivent chacun une note : pleine si le loyer est sous la moitié de ta limite, si le trajet est sous 15 min ou si la surface atteint 90 m², puis de plus en plus basse ;
  - les trois notes sont multipliées entre elles, donc une très mauvaise note n'est pas rattrapée par les deux autres ;
  - un profil comme « trajet court » donne 2,5 fois plus de poids à son critère ;
  - pour les réglages conseillés, le calcul ajoute la part des annonces accessibles, afin de garder du choix ;
  - tailles étudiées : F2 de 35 à 50 m², F3 de 55 à 72 m², F4 de 75 à 95 m².
- **Source :** loyers et nombre d'annonces de l'ANIL (relevés de 2019 à 2025), temps de trajet calculés par le dashboard. La part d'annonces indique où le marché est le plus actif, pas les annonces disponibles aujourd'hui.
- **Limite :** les notes sont un choix du dashboard, pas une norme. Les villes avec moins de 100 annonces relevées, ou moins d'un logement par mois dans ton budget, sont marquées « peu de choix » et classées après.

### Trouvabilité

![Carte de la rareté des F2 à 1 000 euros maximum](public/captures/rarete.webp)

- **Sert à** savoir si le logement cherché existe vraiment dans une ville. Elle est affichée à part et n'entre pas dans le score des bons compromis.
- **Nombre par mois :** combien de logements de ton type se libèrent chaque mois, à la bonne surface et dans ton budget.

| Logements par mois | Affichage |
|---|---|
| moins de 1 | Presque introuvable |
| 1 à 4 | Rare |
| 4 à 12 | Du choix |
| 12 et plus | Beaucoup de choix |

- **Fonctionne ainsi :**
  - le recensement donne les appartements privés loués vides où quelqu'un a emménagé pendant une année complète, par taille ;
  - la carte des loyers donne le prix moyen et sa fourchette, d'où la part qui passe sous ton loyer maximum ;
  - avec la surface automatique, on compte à partir de la taille minimum du type choisi.
- **Grand F2 ou petit F3 :** compare les F2 de 40 m² et plus aux F3 de 40 à 60 m², dans le même budget.
- **Dans la recherche :** critère « Offre dans mon budget », tri « Le plus facile à trouver », comparateur et export.
- **Sur la carte :** le bouton « Rareté » donne une couleur à chacun des quatre niveaux, du rouge (presque introuvable) au bleu foncé (beaucoup de choix). La légende compte les villes de chaque niveau parmi celles qui respectent ton trajet maximum et tes critères de secteur. Les villes trop chères restent colorées, car c'est souvent là que ton logement est le plus rare. La carte suit le type, la surface et le loyer maximum choisis.
- **Source :** Insee, recensement 2023 ; ANIL pour les loyers.
- **Limite :** c'est une estimation, **pas le nombre d'annonces en ligne**. La vitesse de disparition et les baisses de prix ne viennent que des [annonces que tu suis](#suivi-dannonces). Les meublés ne sont pas comptés.

### Écart entre F2 et F3

- **Sert à** repérer les villes où prendre un F3 plutôt qu'un F2 est le plus avantageux.
- **Le plus simple :** clique sur « Voir où un F3 est plus avantageux », sous le choix F2, F3, F4. La carte passe à « Avantage du F3 » et la liste se trie du plus au moins avantageux.
- **Où le voir :** dans la liste, au survol de la carte des loyers, dans la fiche, le comparateur et l'export CSV.
- **Fonctionne ainsi :**
  - écart = prix au m² du F3 comparé à celui du F2 dans la même commune ; −30 % veut dire que chaque m² coûte 30 % de moins en F3 ;
  - surcoût = loyer d'un F3 de 62 m² moins celui d'un F2 de 42 m². Ces surfaces sont fixes pour comparer les villes entre elles ; s'il est négatif, le F3 est estimé moins cher que le F2.
- **Source :** Carte des loyers 2025 (ANIL). Les prix de référence valent pour un petit logement de 37 m² et un grand de 72 m².
- **Fiabilité :** 387 communes ont assez d'annonces pour les deux tailles. Le F3 y est toujours moins cher au m², de 4 à 35 %, avec une médiane de 21 %. Pour les 878 autres, l'écart est précédé de « ≈ », classé après et laissé en gris sur la carte.
- **Limite :** l'écart entre F3 et F4 n'existe pas dans la source. Si tu choisis F3 ou F4, c'est l'écart avec le F2 qui s'affiche.

### Surface et loyer maximum

- **Sert à** ne garder que les communes dans ton budget.
- **Fonctionne ainsi :** loyer estimé = prix moyen au m² × surface. Ce sont des logements non meublés, **charges comprises**.

### Trajet maximum

- **Sert à** écarter les communes trop éloignées. Il compare le temps de la commune, décrit plus haut, à ta limite.

### Budget réel

- **Sert à** connaître le loyer conseillé et le coût total d'un secteur.
- **Fonctionne ainsi :**
  - loyer conseillé = un tiers des revenus nets, additionnés si vous êtes deux ;
  - transports et vélo + train : Navigo à 93,40 € par mois, moins la part remboursée par l'employeur (50 % par défaut) ;
  - voiture : distance à vol d'oiseau + 30 %, aller et retour, 21 jours par mois, à 0,20 € du kilomètre par défaut ;
  - vélo : 0 €.
- **Source :** tes propres chiffres. Le prix du Navigo est écrit dans `src/model.js` ; il vient d'un article de presse et n'a pas été vérifié sur le site officiel.
- **Limite :** le filtre « loyer maximum » porte sur le loyer seul. Le trajet est ajouté dans la fiche, le comparateur et le tri par coût. Assurance, parking et entretien de la voiture ne sont pas comptés, sauf si tu augmentes le prix au kilomètre.

### Critères de secteur

- **Sert à** masquer les communes qui ne conviennent pas.

| Critère | Condition pour garder une commune |
|---|---|
| Offre dans mon budget | nombre estimé de logements par mois au moins égal à la valeur choisie |
| Départs en pointe | attente entre deux départs au plus égale à la valeur choisie ; à vélo ou en voiture, le critère ne s'applique pas |
| Ligne | une gare de cette ligne se trouve dans la commune |
| Commerces, écoles et santé | score au moins égal à la valeur choisie |
| Zones inondables | 10 % du territoire au plus |
| Bruit des avions | 10 % du territoire au plus |
| Nuisances | 50 % du territoire très exposé au plus |
| Fibre | 90 % des locaux raccordables au moins |
| Loyers encadrés | commune soumise à l'encadrement |

Les calculs derrière ces critères sont décrits dans [Cadre de vie](#4-cadre-de-vie).

## 3. Carte

![Carte des loyers](public/captures/accueil.webp)

| Vue | Ce qu'elle montre |
|---|---|
| **Loyers** | le prix moyen au m² de chaque commune |
| **Trajet** | le temps vers le travail, carré par carré ; gris si trop loin ou non desservi |
| **Superposés** | la couleur du loyer, voilée quand le trajet s'allonge |
| **Rareté** | les chances de trouver ton logement, en quatre couleurs ; voir [Trouvabilité](#trouvabilité) |
| **Autres cartes** | les meilleurs compromis, l'attente entre deux départs, l'avantage du F3, ou une des dix cartes de cadre de vie décrites plus bas |

- **Communes estompées :** elles ne respectent pas tes filtres.
- **Lignes :** affiche RER, trains, métros, trams et câble, avec leurs gares. Source : Île-de-France Mobilités. Les bus et les TER ne sont pas dessinés, et quelques arrêts ne sont pas reconnus (TER, CDGVAL, Orlyval, métro 18).
- **Fond de carte :** OpenFreeMap, à partir d'OpenStreetMap, chargé en direct.

## 4. Cadre de vie

Ces informations existent en carte et dans la fiche de chaque commune.

| Information | Ce qui est mesuré | Source |
|---|---|---|
| **Évolution des loyers** | écart entre 2022 et 2025 | ANIL |
| **Commerces, écoles et santé** | score sur 100, voir ci-dessous | Insee, base des équipements 2023 |
| **Espaces verts** | surface ouverte au public dans la commune, en m² par habitant sur la carte et en hectares dans la fiche | Institut Paris Region |
| **Cumul de nuisances** | part du territoire dans les trois classes les plus exposées sur six (bruit, air, sols, eau) | Institut Paris Region |
| **Bruit des avions** | part du territoire dans un plan d'exposition au bruit | DGAC, fichiers de 2020 |
| **Zones inondables** | part du territoire en zone inondable | Institut Paris Region |
| **Vols et violences** | vols avec armes, vols violents, vols sans violence et violences hors famille, pour 1 000 habitants | Ministère de l'Intérieur (SSMSI), 2025 |
| **Cambriolages** | cambriolages pour 1 000 logements | Ministère de l'Intérieur (SSMSI), 2025 |
| **Fibre** | part des locaux raccordables | Arcep, 30 septembre 2026 |
| **Passoires thermiques** | part des appartements diagnostiqués classés F ou G | Ademe |

**Score commerces, écoles et santé.** On compte les équipements à moins de 1,5 km de la mairie. Chaque catégorie est pleine à partir de : 3 écoles, 2 collèges ou lycées, 3 supermarchés ou supérettes, 4 boulangeries, 6 médecins généralistes, 2 pharmacies. Le score est la moyenne des six. Ces seuils sont un choix du dashboard, pas une norme officielle.

**À lire avec prudence**

- **Délinquance :** pour les petits nombres, le ministère ne publie pas le chiffre communal mais une valeur estimée. C'est le cas d'au moins un indicateur de vols et violences dans 1 165 communes sur 1 265, et des cambriolages dans 721. La fiche le signale. Le taux est aussi gonflé là où beaucoup de gens passent sans habiter.
- **Évolution des loyers :** affichée seulement si la commune a sa propre estimation chaque année, soit 436 communes en F2 et 348 en F3 et F4.
- **DPE :** affiché à partir de 20 diagnostics, soit 781 communes. Seuls les logements diagnostiqués sont comptés.
- **Zones inondables et bruit :** ce sont des parts de commune. Pour une adresse précise, vérifie sur [Géorisques](https://www.georisques.gouv.fr/).

## 5. Liste et fiche d'une commune

### Liste

- **Sert à** classer les communes qui respectent tes filtres.
- **Loyer, trajet et surface :** le tri par [bon compromis](#bons-compromis).
- **Loyer et trajet :** chaque commune reçoit un rang de loyer et un rang de trajet, à poids égal. La plus petite somme passe en tête.
- **Autres tris :** loyer, trajet, coût total, le plus facile à trouver, avantage du F3, nom.

### Fiche

![Fiche de Sartrouville](public/captures/fiche.webp)

- **Loyer estimé, écart et fourchette :** l'écart compare la commune à la médiane des communes d'Île-de-France hors Paris. La fourchette est celle publiée par l'ANIL.
- **Fiabilité :** la fiche indique le nombre d'annonces utilisées, ou précise que le loyer est estimé à partir de communes comparables. Seules 481 communes en F2 et 390 en F3 et F4 ont leur propre estimation.
- **Trouvabilité et fiabilité du trajet :** voir [Trouvabilité](#trouvabilité) et [Fiabilité du trajet](#fiabilité-du-trajet).
- **Itinéraire :** un trajet réel des horaires officiels, entre **la mairie** et ton travail. Il est calculé pour une seule heure, donc il peut différer un peu du temps moyen.
- **Loyers encadrés :** plafond de loyer 2026 pour un logement vide, hors charges. Il concerne 17 communes de Plaine Commune et d'Est Ensemble. Le plafond varie selon le secteur et l'époque de l'immeuble, d'où une fourchette. Source : loyerconforme.com, à confirmer sur le site de la préfecture avant toute démarche.

### Liens vers les annonces

- **Sert à** ouvrir Bien'ici, Leboncoin ou SeLoger avec la commune, le nombre de pièces et le loyer maximum.
- **Fonctionne ainsi :** le dashboard fabrique seulement l'adresse de la page. Il ne lit rien sur ces sites.
- **Limite :** sur SeLoger, le loyer maximum est à remettre à la main, car leur site demande un code interne qu'il ne publie pas. Ces sites changent parfois leurs adresses : si un lien casse, il se corrige dans `adLinks`, dans `src/main.js`.

## 6. Favoris et annonces

### Favoris et comparateur

![Comparateur de trois villes](public/captures/comparateur.webp)

- **Sert à** garder des communes et les comparer côte à côte. La meilleure valeur de chaque ligne est surlignée.
- **Source :** les mêmes données que la fiche.

### Suivi d'annonces

![Annonces suivies, exemples fictifs](public/captures/annonces.webp)

- **Sert à** savoir si une annonce est chère pour son secteur, et où tu en es.
- **Fonctionne ainsi :** tu saisis le loyer charges comprises, la surface et la commune. Le prix au m² est comparé à la moyenne officielle de la commune :

| Écart | Affichage |
|---|---|
| 8 % ou plus en dessous | sous le secteur |
| moins de 8 % d'écart | dans la moyenne |
| 8 % ou plus au-dessus | au-dessus du secteur |

- **Statuts :** à contacter, contacté, visite prévue, dossier envoyé, refusé. Une annonce refusée disparaît de la carte.
- **Durée et prix :** le dashboard retient la date d'ajout et chaque changement de loyer. Le bouton « Elle n'est plus en ligne » note la date de retrait. La fiche de la ville résume ensuite tes annonces : nombre depuis 30 jours, part dans ton budget, baisses de prix et délai avant retrait. Ce délai part du jour où tu as ajouté l'annonce, pas de sa publication.
- **Plafond légal :** affiché si la commune est encadrée. Il est **hors charges** alors que ton loyer est charges comprises : retire les charges avant de comparer.
- **Limite :** l'avis sur le prix ne tient pas compte de l'état, de l'étage ni du quartier. Les petites surfaces sont souvent plus chères au m².

### Analyse d'une adresse

![Analyse de l'adresse de la mairie de Houilles](public/captures/adresse.webp)

- **Sert à** juger le quartier, et pas seulement la ville. Deux accès : « Analyser l'adresse » sur une annonce qui a une adresse, ou « Tester une adresse » sans rien enregistrer.

| Information | Comment elle est obtenue | Source |
|---|---|---|
| **Marche jusqu'à la gare** | chemin réel à pied, à 4,5 km/h | IGN |
| **Services à pied** | boulangerie, supermarché, médecin, pharmacie, salle de sport et piscine les plus proches, par le chemin réel | Insee, ministère des Sports, IGN |
| **Bruit des transports** | route, train et avion réunis, dans un carré de 25 m | Bruitparif, 2024 |
| **Qualité de l'air** | niveau dans le même carré | Airparif, 2024 |
| **Chaleur** | exposition du pâté de maisons, le jour et la nuit | Institut Paris Region |
| **Relief** | montée, descente et pente la plus forte jusqu'à la gare | IGN |
| **Éclairage et vélo** | rues longées signalées éclairées, et rues à 30 km/h ou avec piste | OpenStreetMap |
| **Parking vélo** | places sécurisées et libres à moins de 350 m de la gare | Île-de-France Mobilités |
| **Trajet** | temps et fiabilité depuis l'adresse exacte | calcul du dashboard |

- **Fonctionne ainsi :** l'analyse prend quelques secondes et reste enregistrée avec l'annonce. Le trajet, lui, est recalculé avec ton lieu de travail actuel. Si un service ne répond pas, le reste s'affiche quand même.
- **Limites :**
  - le bruit ne peut pas être séparé entre route et train, et un côté cour peut être bien plus calme ;
  - l'éclairage et les pistes dépendent des contributeurs d'OpenStreetMap, d'où le nombre de rues « sans information » ;
  - des salles de sport privées peuvent manquer, et un parking vélo absent du fichier peut exister ;
  - les équipements datent de 2023 : un commerce a pu fermer.

### Import d'un e-mail d'alerte

- **Sert à** ajouter plusieurs annonces d'un coup, depuis une alerte Leboncoin, SeLoger ou autre.
- **Fonctionne ainsi :** tu colles le texte ou choisis un fichier `.eml`. Le dashboard repère les prix entre 300 et 6 000 €, puis cherche autour la surface, les pièces, la commune et le lien. Tu corriges avant d'ajouter. Si l'annonce est déjà suivie (même lien, même ville, même surface), seul son prix est mis à jour.
- **Limite :** testé uniquement sur des e-mails fictifs. Il n'a aucun accès à ta messagerie.

## 7. Partage, export et affichage

![Mode sombre](public/captures/sombre.webp)

- **Lien de partage :** contient tes filtres, tes lieux de travail et tes favoris, mais ni tes revenus ni tes annonces. Il ne s'ouvre que là où le dashboard tourne.
- **Export CSV :** la liste filtrée, avec loyers, trajets et cadre de vie, lisible dans un tableur.
- **Mode sombre :** change l'interface, le fond de carte et les couleurs.

## 8. Sources

| Donnée | Producteur | Mode |
|---|---|---|
| [Carte des loyers 2022 à 2025](https://www.data.gouv.fr/datasets/carte-des-loyers-indicateurs-de-loyers-dannonce-par-commune-en-2025) | ANIL, ministère du Logement | fichier |
| [Communes et contours](https://geo.api.gouv.fr/) | API Géo | fichier |
| [Horaires des transports](https://data.iledefrance-mobilites.fr/explore/dataset/offre-horaires-tc-gtfs-idfm/) | Île-de-France Mobilités | fichier |
| [Tracé des lignes](https://data.iledefrance-mobilites.fr/explore/dataset/traces-des-lignes-de-transport-en-commun-idfm/) | Île-de-France Mobilités | fichier |
| [Gares et stations](https://data.iledefrance-mobilites.fr/explore/dataset/emplacement-des-gares-idf-data-generalisee/) | Île-de-France Mobilités | fichier |
| [Équipements](https://data.iledefrance.fr/explore/dataset/bpe23-nettoye/) | Insee | fichier |
| [Espaces verts](https://data.iledefrance.fr/explore/dataset/espaces-verts-et-boises-surfaciques-ouverts-ou-en-projets-douverture-au-public/) | Institut Paris Region | fichier |
| [Cumul de nuisances](https://data.iledefrance.fr/explore/dataset/scores-multiexposition-environnementale-communes/) | Institut Paris Region | fichier |
| [Zones inondables](https://data.iledefrance.fr/explore/dataset/zone-inondable-sdrif-e/) | Institut Paris Region | fichier |
| [Bruit des avions](https://www.data.gouv.fr/datasets/zonage-des-plan-dexposition-au-bruit-peb/) | DGAC | fichier |
| [Délinquance enregistrée](https://www.data.gouv.fr/datasets/621df2954fa5a3b5a023e23c/) | SSMSI, ministère de l'Intérieur | fichier |
| [Fibre](https://data.arcep.fr/fixe/maconnexioninternet/) | Arcep | fichier |
| [DPE des logements existants](https://data.ademe.fr/datasets/dpe03existant) | Ademe | fichier |
| [Encadrement des loyers](https://loyerconforme.com/open-data/encadrement-des-loyers/) | loyerconforme.com | fichier |
| [Recensement, logements 2023](https://www.insee.fr/fr/statistiques/9070285) | Insee | fichier |
| [Ponctualité Transilien](https://ressources.data.sncf.com/explore/dataset/ponctualite-mensuelle-transilien/) | SNCF | fichier |
| [Air et bruit 2024](https://www.bruitparif.fr/) | Bruitparif, Airparif | fichier |
| [Équipements sportifs](https://equipements.sports.gouv.fr/explore/dataset/data-es/) | Ministère des Sports | fichier |
| [Parkings vélo](https://data.iledefrance-mobilites.fr/explore/dataset/parking-velos-ile-de-france-mobilites/) | Île-de-France Mobilités | fichier |
| [Îlots de chaleur](https://data.iledefrance.fr/explore/dataset/ilots-de-chaleur-urbains-icu-classification-des-imu-en-zone-climatique-locale-lc/) | Institut Paris Region | en direct |
| [Éclairage et pistes](https://overpass-api.de/) | OpenStreetMap | en direct |
| [Adresses, marche, relief et voiture](https://geoservices.ign.fr/) | IGN | en direct |
| [Fond de carte](https://openfreemap.org/) | OpenFreeMap, OpenStreetMap | en direct |

« Fichier » : téléchargé par `npm run data`. « En direct » : demandé pendant l'utilisation, donc une connexion est nécessaire.

## 9. Vie privée

- **Envoyé à l'IGN :** ce que tu tapes dans un champ d'adresse, y compris l'adresse d'une annonce, les points choisis sur la carte et ton lieu de travail en mode voiture.
- **Envoyé pendant l'analyse d'une adresse :** la position de l'adresse à l'IGN et au portail de données de la Région, et le chemin jusqu'à la gare à Overpass (OpenStreetMap). Ni ton lieu de travail, ni le loyer, ni le lien de l'annonce ne sont transmis.
- **Envoyé à OpenFreeMap :** les zones de carte affichées.
- **Gardé dans ton navigateur :** réglages, revenus, favoris, annonces et notes. Vider les données du site les efface, et un autre navigateur ne les voit pas.
- **Lu sans être envoyé :** le contenu des e-mails importés.

## 10. Mettre à jour les données

```bash
npm run data
```

Compte environ trois minutes et 500 Mo sur le disque. À relancer à peu près une fois par mois, car les horaires publiés couvrent environ 30 jours. Le mardi le mieux desservi est choisi automatiquement.

La délinquance prend toujours la dernière année publiée, et la fibre la dernière livraison de l'Arcep. En revanche, **les nouvelles années de la carte des loyers, du bruit des avions, du recensement et de la carte air et bruit ne sont pas détectées** : leurs adresses sont à changer dans `scripts/fetch-data.sh`. Le tarif Navigo est dans `src/model.js`, et la date de la fibre affichée dans `src/scales.js`.
