# Catalogue : ce qu'il reste à relire

Le catalogue compte 306 produits, dans `apps/api/database/seeds/catalogue_categories.json`. Chaque
code existe dans la nomenclature et a un taux RITA dans les 5 DOM. Les codes ont été choisis par un
agent : personne ne les a encore relus. Quand un produit existe en plusieurs matières au même taux,
un seul code le représente.

## Codes à confirmer

Le classement douanier se discute, ou le taux change avec un détail que le visiteur ne donne pas.

| Produit | Code retenu | Pourquoi vérifier |
|---|---|---|
| Coque de téléphone | 3926909790 | Un étui peut relever de 4202 |
| Cartouche d'encre, toner | 8443999000 | Une cartouche sans tête d'impression peut relever de 3215 |
| Enceinte Bluetooth | 8518220090 | Même code qu'un haut-parleur filaire |
| Lunettes de vue | 9004901000 | Verres en plastique ; en verre, l'octroi de mer de la Guadeloupe passe de 20 à 7 % |
| Couches | 9619008100 | Taux différent selon la matière dans plusieurs DOM |
| Pâte à tartiner | 1806906099 | Avec cacao ; sans cacao, autre position |
| Multicuiseur (Cookeo) | 8516609000 | Un autocuiseur électrique peut aussi relever de 8516797090, au même taux dans les 5 DOM |
| Huile moteur | 2710198190 | Contrairement à une huile synthétique (3403) |
| Cadre photo en plastique | 3924900090 | Un cadre décoratif peut relever de 3926, au même taux dans les 5 DOM |
| Meuble en métal | aucun | RITA n'a pas de taux d'octroi de mer pour 9403208000 : seul le lit en métal est couvert |

## Produits séparés parce que le taux change

La recherche pose alors une question. À relire : les libellés sont-ils clairs pour tout le monde ?

| Recherche | Choix proposés |
|---|---|
| matelas | mousse, latex, ressorts |
| valise | plastique ou toile, cuir ou métal |
| ceinture | cuir, tissu, similicuir ou plastique |
| draps | coton, polyester uni |
| assiettes | porcelaine, faïence ou grès |
| casserole, poêle | inox, acier ou fonte ; aluminium |
| échelle | aluminium, acier |
| gourde | isotherme, inox, plastique |
| rasoir | électrique, jetable, manuel à lames |
| gants | textile, cuir |
| cadre | bois, métal, plastique |
| climatiseur | split, monobloc ou mobile |
| ampoule | LED, halogène |
| moto | par cylindrée |
| scooter | par cylindrée, électrique |
| cuisinière | électrique, à gaz |
| barbecue | électrique, à charbon ou à gaz |
| meuble | salon, chambre, cuisine, plastique |
| chocolat | tablette, bonbons |
| compléments alimentaires | sans sucre ni amidon, sucré |

## Volontairement absents

Alcool et tabac : des droits d'accise s'ajoutent, que TaxDOM ne calcule pas.

Faux ongles : leur position (sans doute 3926) reste à confirmer.

## Limite connue

« moto » ne propose que les modèles à essence : les cinq choix d'une question sont déjà pris. Une
moto électrique se cherche par « moto électrique ».
