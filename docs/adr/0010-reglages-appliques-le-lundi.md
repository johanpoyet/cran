# ADR 0010 — Rythme et macros appliqués le lundi suivant

- Statut : accepté (décision de Johan, 2026-12-26)
- Date : 2026-12-26

## Contexte

L'écran Objectifs (S8-3) permet de changer le rythme de prise et les macros par kg. La spec ne dit pas quand ils prennent effet. Elle dit aussi que, sans assez de données, la semaine garde la cible précédente : un nouveau rythme resterait alors sans effet pendant des semaines.

## Décision

- Un nouveau rythme ou de nouvelles macros par kg comptent à partir du lundi suivant, au recalcul de la semaine. La cible de la semaine en cours ne bouge pas.
- Sans assez de données (`insufficient_data`), seul le maintien est gardé. La cible devient maintien + surplus du rythme choisi, et les macros se calculent sur le dernier poids de tendance connu. À réglages égaux, les calories ne changent donc pas, mais les grammes suivent le poids.
- Si les protéines et les lipides ne tiennent plus dans la cible, les lipides baissent d'abord, puis les protéines : une semaine a toujours une cible.
- Les jours de séance et leur bonus comptent tout de suite : ils s'ajoutent jour par jour, hors de `weekly_targets`.

## Conséquences

- Le bandeau de « Ta journée » dit que la cible suit le rythme choisi quand le surplus a changé d'une semaine à l'autre.
- Les macros par kg de la semaine en cours sont notées sur le téléphone (`local_meta`) quand elles changent, pour annoncer le changement. Un autre téléphone applique bien les nouvelles macros le lundi, mais ne les annonce pas.
- Aucun changement de l'API ni du modèle de données.
