# PWA de commande par QR code

Application PWA en français, construite avec React, Vite et TypeScript.
Toute la configuration visible vient de Supabase : nom, médias, accueil,
thème, horaires, emplacements et produits.

## Lancer en local

Prérequis : Node.js 20.19 ou plus récent et npm.

```sh
npm install
npm run dev
```

Ouvrir l’adresse locale affichée par Vite. Tant que les variables Supabase ne
sont pas configurées, l’application affiche « Configuration requise » et ne
présente aucune donnée de démonstration.

## Configuration Supabase

Copier `.env.example` vers `.env`, puis renseigner l’URL du projet et sa clé
publique `anon` après les avoir récupérées ensemble dans Supabase. Ne jamais
mettre la clé `service_role` dans ce fichier frontend, le code ou Git. Après
toute modification de `.env`, redémarrer le serveur Vite.

### Déploiement GitHub Pages

Le dépôt déploie le frontend depuis la branche `main` avec GitHub Actions.
Dans **Settings → Secrets and variables → Actions**, créer les secrets
`VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` avec les valeurs publiques
`anon` du projet Supabase. Ne jamais utiliser la clé `service_role`.
Dans **Settings → Pages**, choisir **GitHub Actions** comme source de build.
Après le premier déploiement réussi, le site sera disponible à
`https://doulessem.github.io/hotel-tchad/`.

Avant d’exécuter le SQL, vérifiez que le projet Supabase est le bon et exportez
une sauvegarde : cette migration supprime les tables et données applicatives
existantes. Elle ne supprime pas les comptes de `auth.users`.

**Attention :** le fichier `supabase/migrations/001_reset_and_rebuild.sql` de
ce dépôt est actuellement tronqué et ne contient pas la migration annoncée.
Ne l’exécutez pas. Il faut restaurer le SQL attendu avant une nouvelle
installation de la base. Le script attendu crée les tables, les fonctions RPC sécurisées, les politiques RLS,
le bucket public `medias` et Realtime. Il conserve tous les comptes
`auth.users`, rattache en priorité le compte marqué administrateur dans
l’ancien profil, puis utilise le premier compte Auth existant si aucun profil
administrateur n’est trouvé.

Complétez ensuite le nom, les médias, l’adresse et les coordonnées de
l’établissement depuis l’espace **Administration → Apparence**. L’adresse
e-mail et le mot de passe de l’administrateur sont ceux de Supabase Auth.

## Commandes utiles

```sh
npm run dev
npm run build
npm run lint
```

Sans URL et clé publique Supabase, l’application affiche **Y02 Configuration
requise**. Après déploiement du SQL et configuration de `.env`, redémarrez Vite.
