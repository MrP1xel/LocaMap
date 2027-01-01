# Déployer Locamap

Locamap se déploie dans un conteneur, avec Docker ou Kubernetes. L'image contient le site et ses données : ni base de données, ni volume, ni mot de passe à prévoir.

| Élément | Valeur |
|---|---|
| Serveur | nginx, sans droits administrateur (utilisateur 101) |
| Port du conteneur | 8080 |
| Test de bon fonctionnement | `/healthz` |
| Taille de l'image | environ 150 Mo |
| Mémoire | quelques Mo au repos, limitée à 128 Mo |
| Dossier inscriptible | `/tmp` seulement |

Les calculs se font dans le navigateur, donc le serveur ne fait qu'envoyer des fichiers.

## Avec Docker

Depuis le dossier du projet :

```bash
docker build -t locamap:1.0.0 .
```

```bash
docker run -d --name locamap -p 8088:8080 --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges --restart unless-stopped locamap:1.0.0
```

Le site est sur http://localhost:8088. Pour l'arrêter et le supprimer :

```bash
docker rm -f locamap
```

### Avec Docker Compose

Le fichier `compose.yaml` contient les mêmes réglages. Il demande le module Compose de Docker.

```bash
docker compose up -d --build
```

Pour un autre port : `LOCAMAP_PORT=9000 docker compose up -d`.

## Avec Kubernetes

Les fichiers sont dans `deploy/k8s` et s'appliquent avec `kubectl`, sans autre outil.

**1. Envoyer l'image dans ton registre.** Remplace `registry.example.com` par le tien.

```bash
docker build -t registry.example.com/locamap:1.0.0 .
```

```bash
docker push registry.example.com/locamap:1.0.0
```

**2. Adapter trois valeurs.**

| Fichier | À changer |
|---|---|
| `deploy/k8s/kustomization.yaml` | `newName` et `newTag` : l'adresse et la version de l'image |
| `deploy/k8s/ingress.yaml` | `host` : le nom de domaine du site |
| `deploy/k8s/ingress.yaml` | `ingressClassName`, si le cluster n'a pas de contrôleur par défaut |

Pour un registre privé, crée un secret d'accès dans l'espace `locamap` et indique son nom dans `imagePullSecrets`, dans `deployment.yaml`.

**3. Vérifier le cluster visé, puis déployer.**

```bash
kubectl config current-context
```

```bash
kubectl apply -k deploy/k8s
```

```bash
kubectl -n locamap rollout status deployment/locamap
```

**Essayer sans nom de domaine :**

```bash
kubectl -n locamap port-forward service/locamap 8088:80
```

**Tout supprimer :**

```bash
kubectl delete -k deploy/k8s
```

### Ce qui est créé

- **Espace `locamap` :** il applique le niveau de sécurité `restricted` de Kubernetes.
- **Deployment :** deux copies, réparties si possible sur deux machines. Une mise à jour remplace les copies une par une, sans coupure.
- **Service et Ingress :** l'accès au site depuis le cluster, puis depuis l'extérieur. L'Ingress est standard, donc compatible avec Traefik et d'autres contrôleurs.

### Sans registre, sur une seule machine

- **kind :** `kind load docker-image registry.example.com/locamap:1.0.0 --name <cluster>`
- **k3s :** `docker save registry.example.com/locamap:1.0.0 | sudo k3s ctr images import -`

## HTTPS et accès

- **HTTPS :** conseillé dès que le site n'est plus sur `localhost`. Sans lui, le navigateur refuse la copie automatique du lien de partage, et une fenêtre affiche le lien à copier. Un exemple est prêt dans `ingress.yaml`.
- **Pas de mot de passe :** toute personne qui atteint l'adresse peut utiliser le site. Elle ne voit pas tes réglages ni tes annonces, qui restent dans ton navigateur.
- **Adresse différente, réglages différents :** le navigateur enregistre les réglages par adresse. Ceux de `localhost:5173` n'apparaissent donc pas sur la version déployée. Le lien de partage transfère les filtres, les lieux de travail et les favoris, mais pas les revenus ni les annonces.
- **À la racine du domaine :** le site ne fonctionne pas dans un sous-dossier comme `exemple.fr/locamap`.
- **Accès à Internet :** il est nécessaire dans le navigateur des visiteurs (fond de carte, adresses, voiture), pas dans le conteneur.

## Mettre à jour

Les données sont dans l'image. Comme les horaires couvrent environ un mois, il faut reconstruire l'image à peu près au même rythme :

1. `npm run data`, sur ta machine.
2. Construire l'image avec un **nouveau** numéro, par exemple `1.0.1`, et l'envoyer dans le registre.
3. Changer `newTag` dans `kustomization.yaml`, puis relancer `kubectl apply -k deploy/k8s`.

Garde un numéro différent à chaque fois : avec le même, Kubernetes peut continuer à utiliser l'ancienne image. Pour revenir en arrière : `kubectl -n locamap rollout undo deployment/locamap`.

## Images de base internes

Si Docker Hub n'est pas accessible, indique les copies de ton registre :

```bash
docker build --build-arg NODE_IMAGE=registry.example.com/node:24-alpine --build-arg NGINX_IMAGE=registry.example.com/nginx-unprivileged:stable-alpine -t locamap:1.0.0 .
```

La construction télécharge aussi les bibliothèques du site depuis npm.

## En cas de problème

| Problème | Solution |
|---|---|
| `port is already allocated` | choisir un autre port à la place de 8088 |
| `ImagePullBackOff` | vérifier `newName`, `newTag` et l'accès au registre |
| L'adresse ne répond pas, mais `port-forward` fonctionne | vérifier `host`, le DNS et `ingressClassName` |
| Les pods ne démarrent pas | `kubectl -n locamap describe pod` et `kubectl -n locamap logs deployment/locamap` |
