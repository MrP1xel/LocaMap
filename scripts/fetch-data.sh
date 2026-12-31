#!/usr/bin/env bash
# Télécharge les données ouvertes dans .data-cache puis régénère public/data.
# Usage : npm run data [-- AAAA-MM-JJ]   (la date force le jour des horaires)
set -euo pipefail
cd "$(dirname "$0")/.."
C=.data-cache; mkdir -p $C public/data
S=https://static.data.gouv.fr/resources
L=$S/carte-des-loyers-indicateurs-de-loyers-dannonce-par-commune-en
G=https://geo.api.gouv.fr
I=https://data.iledefrance.fr/api/explore/v2.1/catalog/datasets
M=https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets
E=https://loyerconforme.com/open-data/encadrement-des-loyers
A=https://data.ademe.fr/data-fair/api/v1/datasets/dpe03existant/values_agg
get() { curl -fsSL --retry 3 --retry-delay 2 "$1" -o "$C/$2.part" && mv "$C/$2.part" "$C/$2" || { echo "Échec du téléchargement : $2" >&2; return 1; }; }
pids=(); bg() { get "$@" & pids+=($!); }

# loyers et communes
bg $L-2025/20251211-144934/pred-app12-mef-dhup.csv app12.csv; bg $L-2025/20251211-144951/pred-app3-mef-dhup.csv app3.csv
bg $L-2024/20241205-153048/pred-app12-mef-dhup.csv r12_2024.csv; bg $L-2024/20241205-145658/pred-app3-mef-dhup.csv r3_2024.csv
bg $L-2023/20240115-134722/pred-app12-mef-dhup.csv r12_2023.csv; bg $L-2023/20240115-134704/pred-app3-mef-dhup.csv r3_2023.csv
bg $L-2022/20221216-154001/pred-app12-mef-dhup.csv r12_2022.csv; bg $L-2022/20221216-154012/pred-app3-mef-dhup.csv r3_2022.csv
bg "$G/communes?codeRegion=11&fields=code,nom,population,codesPostaux,centre,mairie,codeDepartement&format=json" communes.json
for d in 75 77 78 91 92 93 94 95; do bg "$G/departements/$d/communes?format=geojson&geometry=contour&fields=code,nom" c$d.json; done
# transports
bg https://eu.ftp.opendatasoft.com/stif/GTFS/IDFM-gtfs.zip gtfs.zip
bg "$M/traces-des-lignes-de-transport-en-commun-idfm/exports/geojson?where=route_type%20!%3D%20%22Bus%22" lignes.geojson
bg "$M/emplacement-des-gares-idf-data-generalisee/exports/json" gares.json
# cadre de vie
bg "$I/bpe23-nettoye/exports/csv?select=depcom,typequ,lib_equ,longitude,latitude&where=dom%20in%20(%22B%22,%22C%22,%22D%22)" bpe.csv
bg "$I/scores-multiexposition-environnementale-communes/exports/csv?select=insee,nomcom,nb_maille,cl1env_pc,cl2env_pc,cl3env_pc,cl4env_pc,cl5env_pc,cl6env_pc" expo.csv
bg "$I/espaces-verts-et-boises-surfaciques-ouverts-ou-en-projets-douverture-au-public/exports/geojson?where=statutouv%3D%221%22" vert.geojson
bg "https://data.iledefrance.fr/api/datasets/1.0/zone-inondable-sdrif-e/attachments/zone_inondable_sdrif_e_zip/" inond.zip
P=$S/zonage-des-plan-dexposition-au-bruit-peb/20200602
bg $P-202334/c-dgac-peb-metro-za.geojson peb_a.geojson; bg $P-202306/c-dgac-peb-metro-zb.geojson peb_b.geojson
bg $P-202327/c-dgac-peb-metro-zc.geojson peb_c.geojson; bg $P-202316/c-dgac-peb-metro-zd.geojson peb_d.geojson
for f in zones loyers-reference; do bg $E/$f.csv enc_$f.csv; done
for d in 77 78 91 92 93 94 95; do bg "$A?field=code_insee_ban;etiquette_dpe&agg_size=600;7&qs=code_departement_ban%3A$d%20AND%20type_batiment%3Aappartement" dpe_$d.json; done
bg https://data.arcep.fr/fixe/maconnexioninternet/statistiques/last/commune/commune_techno.csv arcep.csv
# offre, adresses et ponctualité
bg https://www.insee.fr/fr/statistiques/fichier/9070285/RP2023_logemtza.zip logements.zip
bg "https://www.bruitparif.fr/pages/En-tete/800%20Le%20bruit%20en%20%C3%8Ele-de-France/300%20carto-air-bruit-en-idf/600%20Opendata%20air-bruit/Couches%20SIG%20air-bruit%202024_9_classes.zip" airbruit.zip
bg "$M/parking-velos-ile-de-france-mobilites/exports/json" velos.json
bg https://ressources.data.sncf.com/api/explore/v2.1/catalog/datasets/ponctualite-mensuelle-transilien/exports/json ponct.json
bg "https://equipements.sports.gouv.fr/api/explore/v2.1/catalog/datasets/data-es/exports/json?select=equip_type_name,equip_coordonnees,inst_nom,equip_prop_type,equip_gest_type,equip_ouv_public_bool&where=reg_code%3D%2211%22%20and%20equip_type_name%20in%20(%22Bassin%20ludique%20de%20natation%22,%22Bassin%20mixte%20de%20natation%22,%22Bassin%20sportif%20de%20natation%22,%22Salle%20de%20musculation%2Fcardiotraining%22)" sport.json
crime=$(curl -fsSL https://www.data.gouv.fr/api/1/datasets/621df2954fa5a3b5a023e23c/ | python3 -c "
import json, sys
print(next(r['url'] for r in json.load(sys.stdin)['resources'] if r['title'].startswith('COM - ') and r['format'] == 'csv.gz'))")
bg "$crime" crime.csv.gz
for p in "${pids[@]}"; do wait "$p"; done

python3 scripts/build_communes.py
npx mapshaper public/data/communes.geojson -dissolve dep -o precision=0.0001 public/data/departements.geojson
python3 scripts/build_quality.py & a=$!
python3 scripts/build_network.py "${1:-}" & b=$!
python3 scripts/build_market.py & c=$!
python3 scripts/build_places.py & d=$!
wait $a; wait $b; wait $c; wait $d
echo "Données à jour."
