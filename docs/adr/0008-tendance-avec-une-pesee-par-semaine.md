# ADR 0008 — Tendance et cible avec une pesée par semaine

- Statut : accepté (décision de Johan, 2026-12-26)
- Date : 2026-12-26

## Contexte

La spec (section 6) suppose des pesées presque quotidiennes : 3 pesées sur 7 jours pour la tendance, 8 en 21 jours pour ajuster la cible. Johan se pèse une fois par semaine et ne veut pas se peser tous les jours : la tendance, le rythme et la cible adaptative ne marcheraient jamais. La courbe de 14 jours ne montrerait que deux points.

## Décision

- Les règles de la spec restent prioritaires quand les pesées sont assez fréquentes.
- Sinon, une régression linéaire sur les pesées des 6 semaines avant la dernière donne la tendance, le rythme et le maintien. Il faut au moins 5 pesées sur 4 semaines (25 jours au minimum, car des pesées hebdomadaires ne tombent pas toujours le même jour), et une dernière pesée de 14 jours au plus.
- Le maintien compare alors l'apport moyen depuis la première de ces pesées, avec la même part de jours complets que la spec (2 sur 3). Le lissage et la limite de ±150 kcal par semaine ne changent pas.
- La courbe couvre 1 mois, 3 mois (par défaut) ou 1 an, au choix. Le choix reste sur le téléphone.

## Conséquences

- Premier ajustement de la cible après environ 4 semaines de pesées hebdomadaires, au lieu de 3 semaines avec des pesées fréquentes.
- Une pesée isolée varie facilement de 0,5 kg : le rythme est moins précis qu'avec des pesées fréquentes, et le badge peut changer d'une semaine à l'autre.
- S7-5 doit lire 6 semaines de journal, et non 21 jours.
- Aucun changement du modèle de données ni de l'API.
