# Index des produits

`apps/api/database/seeds/product_index.jsonl.gz` relie des noms de produits courants à des préfixes
de codes douaniers. L'API s'en sert quand le catalogue ne reconnaît pas une recherche. Aucun modèle
d'IA ne tourne : ni à la construction, ni à la recherche.

```bash
python3 tools/build_product_index.py   # télécharge les sources manquantes, puis réécrit le fichier
```

La première exécution télécharge environ 210 Mo et peut durer une demi-heure, car Wikidata limite le
débit. Ensuite, une reconstruction prend dix secondes.

## Format

Une ligne JSON par produit :

```json
{"name":"casque de vélo","codes":["650610"],"source":"vocabulary"}
```

- `codes` : des **préfixes** de 4 à 10 chiffres, jamais un code à 10 chiffres deviné. À 6 chiffres,
  96 % des groupes ont un seul taux à La Réunion : le préfixe suffit presque toujours.
- Plusieurs codes : la matière ou le type décide (`beurrier` : porcelaine ou faïence).
- Le fichier ne contient aucun taux. Ils viennent de `customs_duty_rates`, au moment de la recherche.

## Sources

Quand deux sources donnent le même nom, la première du tableau l'emporte.

| `source` | Contenu | Origine | Licence |
|---|---|---|---|
| `vocabulary` | Mots de tous les jours | `vocabulary.txt`, écrit à la main | celle du dépôt |
| `category` | Catégories de produits | Taxonomies [Open Food, Beauty, Pet Food et Products Facts](https://github.com/openfoodfacts/openfoodfacts-server/tree/main/taxonomies), reliées aux codes par `anchors_*.txt` | ODbL |
| `wikidata` | Noms et synonymes français de ces catégories | [Wikidata](https://www.wikidata.org/) | CC0 |
| `reference` | Noms anglais, ceux des boutiques étrangères | Mots-clés du [tarif britannique](https://www.trade-tariff.service.gov.uk/), codes limités à 6 chiffres | Open Government Licence v3 |
| `official` | Textes officiels | [Nomenclature combinée 2026](https://op.europa.eu/) et nomenclature RITA du dépôt | réutilisation autorisée par la Commission |
| `product` | Produits réellement vendus en France | Bases [Open Beauty Facts](https://world.openbeautyfacts.org/) et [Open Products Facts](https://world.openproductsfacts.org/) | ODbL |

L'ODbL demande de citer la source et de partager l'index sous la même licence s'il est publié.

## Contenu et précision

Au 24 décembre 2026 : 52 258 noms distincts, dans 1 222 positions à 4 chiffres. 17 441 textes
officiels, 15 578 catégories, 8 362 noms anglais, 6 221 mots courants, 3 249 noms Wikidata et
1 407 produits réels.

| Mesure, index seul | Bonne position (4 chiffres) en premier | Dans les 5 choix |
|---|---|---|
| 100 recherches de `docs/SEARCH_QUERIES.md` | 96 % | 97 % |
| 294 produits du catalogue | 94,6 % | 97,3 % |
| 748 synonymes du catalogue, marques comprises | 73,1 % | 82,9 % |

Ces chiffres sont optimistes : 230 des 306 noms du catalogue sont déjà dans l'index, aux accents,
pluriels et mots vides près, surtout par `vocabulary.txt`. Pour les 76 autres, la bonne position sort
en premier dans 84 % des cas (2 janvier 2027). Les échecs ont aussi servi à régler la recherche et à
corriger des catégories. Ce sont aussi les produits les plus courants,
alors que l'index sert pour ceux que le catalogue ne connaît pas. Ne pas y recopier les noms ni les
synonymes du catalogue.

**À relire** : `vocabulary.txt` et `anchors_*.txt` ont été écrits par un agent, qui a aussi relu
l'échantillon ci-dessous, tiré au hasard. Les erreurs trouvées ont été corrigées ensuite, pour la
plupart ; les taux sont ceux d'avant, donc ceux à attendre dans le reste de l'index.

| Source | Noms relus | Mauvaise position | Douteux |
|---|---|---|---|
| Catégories | 150 | 6 | 8 |
| Wikidata | 40 | 5 | 2 |
| Produits réels | 30 | 1 | 1 |
| Noms anglais | 40 | 0 | 0 |
| Mots courants | 40 | 0 | 0 |

C'est pourquoi l'application propose toujours un choix et ne répond jamais seule à partir de
l'index.

## Corriger une erreur

- Un nom précis : l'ajouter dans `vocabulary.txt`, sous le bon code. Il l'emporte sur tout le reste.
- Une famille entière : corriger la ligne de `anchors_*.txt`. Une catégorie hérite du code de son
  parent le plus proche ; `-` l'écarte, `!` lui donne la priorité sur les autres parents.

Puis relancer la commande et le test `tests/functional/product_index.spec.ts`.

## Apprentissage

Une recherche que le catalogue ne reconnaît pas est comptée dans `product_searches`, sans adresse IP
ni compte ; un texte contenant une adresse e-mail ou un long numéro n'est pas gardé. Une recherche
faite une seule fois est effacée après 90 jours, sauf si elle a été validée.

L'API d'administration (`/v1/admin/product-searches`) les présente, les plus fréquentes d'abord ; la page du dashboard reste à venir. Un nom validé est
utilisé dès la recherche suivante et l'emporte sur ce fichier. Les choix des visiteurs sont affichés
comme indice et ne décident de rien.

Ces noms restent en base : ils ne sont pas ajoutés au fichier, et une reconstruction ne les efface
pas.

## Écartés volontairement

Alcools et tabacs (accises non calculées par l'application), services, noms de plus de 5 positions
possibles, et produits dont le nom ne dit pas ce qu'ils sont.
