# PUSH RIVAL

Duel de pompes en direct entre deux téléphones. *One goal. Two rivals.*

https://eskape26.github.io/push-rival/

## Fonctionnement

Site statique, sans serveur ni compte. Le lien d'invitation contient un secret de 128 bits après le `#`, que le navigateur n'envoie à personne.

- **Synchronisation** : deux relais MQTT publics en parallèle (HiveMQ, EMQX). Un seul suffit. Ils ne voient que des messages chiffrés (AES-GCM).
- **Scores** : chaque joueur signe (ECDSA) son propre état ; personne ne peut écrire celui de l'autre. Les deux téléphones calculent le même résultat avec les mêmes règles (`src/core/game.ts`).
- **Sauvegarde** : sur chaque téléphone, plus 7 jours sur HiveMQ.
- **Caméra (bêta)** : MediaPipe Pose, exécuté sur le téléphone. Aucune image ne sort. Pas encore validé sur un vrai téléphone.

Limite connue : ces relais publics sont gratuits et sans garantie. Pour un usage régulier, prévoir un relais à soi (adresses dans `src/core/net.ts` et `vite.config.ts`).

## Commandes

```
npm install
npm run dev
npm test                 # règles, chiffrement, compteur caméra
npm run build && npm run preview
node tests/e2e.mjs partie    # deux joueurs réels ; aussi : coupure, coop, time, camera, relais-hivemq-coupe, relais-emqx-coupe
```

Chaque envoi sur `main` met le site à jour (`.github/workflows/pages.yml`).
