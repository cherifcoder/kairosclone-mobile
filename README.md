# kairosclone-mobile

Application **React Native** d'entraînement à l'oral avec agents IA gratuits.  
Version mobile autonome du projet `kairosclone` : toutes les données sont stockées localement sur le téléphone, aucun secret n'est embarqué dans l'APK.

## Télécharger l'APK

👉 **https://github.com/cherifcoder/kairosclone-mobile/releases/download/v1.0.3/app-release.apk**

Ouvrez ce lien sur votre téléphone Android, téléchargez le fichier `app-release.apk`, autorisez l'installation de sources inconnues, puis installez.

> Cet APK de release contient le bundle JavaScript (`index.android.bundle`) : il fonctionne sans Metro ni câble USB. Il est signé avec la clé de debug fournie par React Native, donc installable directement, mais non destiné au Google Play Store.

## Modules

- **Accueil** : série journalière, statistiques, séance du jour, accès rapide.
- **Entraînement** : 12 exercices, 24 thèmes, analyse du texte saisi (débit, mots, hésitations, pauses, score) et retour de l'agent.
- **Conversation IA** : 8 scènes × 5 caractères, relance automatique, interruption, timer 3 min, débrief, **mode vocal** (micro + lecture vocale des réponses).
- **Programmes** : 4 parcours guidés (confiance, entretien, débats, diction).
- **Progrès** : graphique, historique, détail et suppression des séances.
- **Profil** : nom, niveau, centres d'intérêt, configuration serveur et IA externe optionnelle, effacement des données.

## Agents IA

L'agent local est **gratuit et fonctionne sans connexion**. Dans `Profil`, vous pouvez renseigner :

- une URL de serveur (`https://…/api/catalog`) pour charger le catalogue depuis Internet ;
- une clé API compatible OpenAI (`AI_BASE_URL`, `AI_MODEL`) pour remplacer l'agent local par un LLM externe.

Aucune clé ni identifiant MongoDB n'est inclus dans le code ou l'APK.

## Construire l'APK

Prérequis : Node.js 24+, JDK 17+, Android SDK (platform 37, build-tools 37).

```bash
npm install
cd android
gradlew assembleDebug
```

L'APK se trouve dans `android/app/build/outputs/apk/debug/app-debug.apk`.

## Démarrer en développement

```bash
npm start
npm run android
```

## Dépôt

https://github.com/cherifcoder/kairosclone-mobile
