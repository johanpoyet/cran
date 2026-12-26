# ADR 0009 — Cible de la semaine calculée sur le téléphone

- Statut : accepté (décision de Johan, 2026-12-26)
- Date : 2026-12-26

## Contexte

S7-5 recalcule la cible à la première ouverture de la semaine. L'ADR 0002 réservait l'écriture de `weekly_targets` au serveur et laissait le choix ouvert : une route dédiée, un calcul au pull, ou une table modifiable par le téléphone.

## Décision

Le téléphone calcule la cible et l'envoie par la synchro, comme le reste des données. Cela marche sans réseau et n'ajoute pas de route. Cela remplace le point « Cibles hebdomadaires en lecture seule » de l'ADR 0002.

- Avant le calcul, l'app synchronise (10 secondes au plus) puis importe les pesées d'Apple Santé.
- Aucun calcul avant un premier pull complet : sur un nouveau téléphone, un historique partiel donnerait une cible fausse, qui remplacerait la bonne sur le serveur.
- L'identifiant de la ligne est tiré de l'utilisateur et du lundi : deux téléphones hors ligne produisent la même ligne, et la dernière écriture gagne.
- L'API vérifie que la semaine commence un lundi et que les valeurs sont plausibles.

## Conséquences

- L'API doit être déployée pour accepter ces lignes. Une API plus ancienne répond `read_only` : le téléphone garde alors la ligne en attente et la renvoie, sans limite d'essais.
- La raison `read_only` reste dans le protocole pour ce cas.
- Pas de migration Postgres ; une migration SQLite ajoute les déclencheurs de la file d'envoi.
- Une semaine sans ouverture de l'app n'a pas de ligne : la cible précédente reste en vigueur.
