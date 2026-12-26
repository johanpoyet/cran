# ADR 0007 — Apple Santé d'abord, Health Connect plus tard

- Statut : accepté (décision de Johan, 2026-12-26)
- Date : 2026-12-26

## Contexte

La spec (S7-2) prévoit l'import du poids depuis Apple Santé (iOS) et Health Connect (Android). L'app n'a encore jamais été compilée ni testée sur Android. De plus, `react-native-health-connect` 6 demande React Native 0.89, alors que l'app est en 0.88 (Expo SDK 58) : il faudrait rester sur la version 5.

## Décision

S7-2 ne livre qu'Apple Santé. Health Connect attend un build Android testable, au plus tôt en S9.

## Conséquences

- Le code propre à Apple est limité à `apps/mobile/src/health/client.ts`. Le reste (`import.ts`, écrans) ne connaît que des pesées avec un identifiant externe et servira aux deux, avec `source = health_connect` à ajouter.
- Sur Android, l'import n'est pas proposé ; la saisie manuelle marche.
- Le schéma accepte déjà `health_connect` comme source : pas de migration à prévoir.
