# Sauvegarde de la base Kalagban

La base Supabase de Kalagban est sur le plan gratuit, qui **n'inclut aucune sauvegarde**.
Le workflow GitHub [`sauvegarde-base.yml`](../.github/workflows/sauvegarde-base.yml) en fait une chaque nuit à 02:00 (heure d'Abidjan).

| Point | Valeur |
| --- | --- |
| Fréquence | Tous les jours à 02:00, et à la demande (bouton « Run workflow ») |
| Contenu | Schémas `public` (boutiques, produits, commandes…), `auth` (comptes) et `storage` (références des fichiers) |
| Chiffrement | AES-256 avec une phrase secrète : le dépôt est public, le fichier n'est donc jamais déposé en clair |
| Conservation | 14 jours, dans les artefacts de GitHub Actions |
| Non inclus | Les fichiers eux-mêmes (photos des produits), qui restent dans Supabase Storage |

## Mise en route (une seule fois, par un administrateur du dépôt)

1. Dans Supabase : **Connect → Session pooler**, copier la chaîne de connexion (port 5432) et y mettre le mot de passe de la base.
2. Dans GitHub : **Settings → Secrets and variables → Actions → New repository secret**, créer deux secrets :
   - `SUPABASE_DB_URL` : la chaîne de l'étape 1 ;
   - `BACKUP_PASSPHRASE` : une phrase secrète d'au moins 20 caractères. **La noter dans un endroit sûr hors de GitHub** : sans elle, les sauvegardes sont illisibles.
3. **Actions → Sauvegarde quotidienne de la base → Run workflow**, pour vérifier que la première sauvegarde réussit.

## Restaurer une sauvegarde

1. Télécharger l'artefact voulu (Actions → une exécution → Artifacts), puis le décompresser.
2. Déchiffrer :
   ```bash
   gpg --decrypt --output kalagban.dump kalagban-AAAA-MM-JJ_HHMM.dump.gpg
   ```
3. Restaurer, **de préférence dans un nouveau projet Supabase** pour vérifier avant de toucher à la production :
   ```bash
   pg_restore --no-owner --no-privileges --clean --if-exists --dbname "<chaîne de connexion du projet cible>" kalagban.dump
   ```

Une restauration écrase les données de la base cible : à décider et faire par un responsable.
