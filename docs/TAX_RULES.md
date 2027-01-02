# Règles de calcul et sources

Sources lues le 24 décembre 2026. À revoir au moins une fois par an, et à chaque réforme douanière.

## Où vivent les montants

Aucun taux, seuil ni frais n'est écrit dans le code : il ne contient que la façon de les appliquer. Un
montant absent de la base bloque le calcul ou s'affiche « non inclus », jamais une valeur devinée.

| Montant | Table | Où le modifier |
|---|---|---|
| Taux de TVA, d'octroi de mer et de droits de douane | `customs_duty_rates` | Collecte RITA |
| Taux d'un produit sans code douanier | `taxes` | Dashboard, Catégories, à la création seulement |
| Franchises, plafond et forfait douanier | `tax_settings` | API d'administration (`/v1/admin/tax-settings`) |
| Frais des transporteurs | `transporter_flow_nodes` et `transporter_flow_edges` | Dashboard, Transporteurs, éditeur de règles |

Les valeurs de départ viennent de `database/seeds/reference`, comme les autres données de référence. Une
modification en base s'applique dès l'estimation suivante.

## Franchises

Au-delà du seuil, tout le colis est taxé, pas seulement le dépassement [6].

| Cas | Seuil | Taxes évitées | Source |
|---|---|---|---|
| Achat ou vente, toutes provenances | 22 € | TVA, octroi de mer | [1] p. 15-16 |
| Cadeau entre particuliers, depuis l'UE | 400 € | TVA, octroi de mer | [1] p. 16, [2] |
| Cadeau entre particuliers, hors UE | 45 € | Droits de douane, TVA, octroi de mer | [1] p. 15-16 |

- Une vente entre particuliers (Vinted, Leboncoin) suit le seuil de 22 €, pas celui de 400 € [2].
- Les seuils se comparent au prix des articles **sans la livraison** [1] p. 19, [3]. La Poste écrit
  l'inverse pour les 400 € [4] ; on suit la douane.
- Des pages plus anciennes de la douane excluent les achats en ligne des 22 €. La note [1], d'avril
  2025, dit qu'ils y ont droit dans les DOM.

- Hors UE, les 22 € n'exonèrent pas des droits de douane : un achat à 15 € peut coûter 3 € de droits,
  et des frais de transporteur.

## Base de calcul

- Les prix s'entendent **hors TVA** : « l'assiette de taxation ne comprend pas la TVA » [6]. Le
  vendeur de l'Hexagone peut rembourser celle qu'il a facturée [6]. Cette source ne vise que la
  Guyane et date de 2019 : à confirmer pour les autres DOM.
- Octroi de mer : prix des articles et livraison, sans la TVA [5] [6].
- TVA : prix des articles, livraison et droits de douane [5]. Elle ne s'applique ni en Guyane ni à
  Mayotte [5].
- Chaque taxe est arrondie à l'euro, comme dans l'ancien simulateur : aucune source trouvée.
- Droits de douane : prix des articles et livraison [13]. L'exemple de la douane pour la Martinique
  confirme qu'ils entrent dans la base de la TVA, mais pas l'octroi de mer : (522 + 11) × 8,5 % = 45 €
  [5].

## Frais du transporteur

Facturés seulement quand des taxes sont dues [4].

| Transporteur | Montant | Condition | Source |
|---|---|---|---|
| Colissimo | 2 ou 5 € | Payé en ligne, selon le type d'envoi | [7] |
| Colissimo | 7,50 € | Payé au facteur ou en point de retrait : Guadeloupe, Martinique, Réunion | [7] |
| Colissimo | 7 € | Même cas : Guyane, Mayotte | [7] |
| Chronopost | 10 € | Destinataire particulier, valeur en douane sous 100 € | [8] |
| Chronopost | 21 € | Valeur en douane sous 1 000 € | [8] |
| Chronopost | 29 € au plus | Valeur en douane au-dessus de 1 000 € | [8] |

Les frais de La Poste valent pour les colis de l'Hexagone et de hors UE. Le document [7] indique
« depuis le 01/07/2021 » : à recontrôler. Le site de Chronopost bloque la lecture automatique ; un
extrait de son calculateur affiche 22 € au lieu de 21 €.

## Achats hors UE

Les DOM font partie du territoire douanier de l'UE [1] p. 21 : les droits de douane s'y appliquent.
Rien n'est dû entre l'Hexagone ou l'UE et les DOM [1] p. 17.

- Jusqu'à 150 € d'articles, depuis le 1er juillet 2026 et jusqu'au 1er juillet 2028 : 3 € par
  catégorie d'article [10], pour un envoi postal [9]. Le même texte couvre les ventes sous IOSS, mais ce
  régime n'existe pas pour les DOM [1] p. 16. Pour un transporteur express, on en **déduit** que le
  droit normal s'applique : à confirmer auprès de la douane.
- Au-delà de 150 € : droit normal du produit [10].
- Depuis le 1er novembre 2026 : 2 € de frais de traitement par catégorie d'article, sans plafond de
  valeur.
- La douane ne réclame ni les 3 € ni les 2 € au particulier, mais au vendeur ou au transporteur, qui
  peut les avoir déjà mis dans le prix [10].
- Les 3 € et les 2 € ne concernent pas les envois entre particuliers [10].

Ce que calcule `/simulator/estimate` :

| Colis hors UE | Droits de douane |
|---|---|
| Cadeau jusqu'à 45 € | Aucun |
| Cadeau de plus de 45 € | Non inclus : dus [3], mais aucun mode de calcul sourcé |
| Achat jusqu'à 150 € d'articles | Non inclus : les 3 € par catégorie sont annoncés à part |
| Achat de plus de 150 € | Droit normal, ajouté au total |
| Achat de plus de 150 €, droit au poids, composé ou antidumping | Non inclus |
| Achat de plus de 150 €, produit hors catalogue | Non inclus, tant que la collecte complète manque |

### Où trouver les droits par pays

La page « Réglementation » de RITA que collecte déjà `tools/scrape_rita_rates.py` contient une
rubrique `DROITS`, et range l'antidumping à part, dans `DMPRETORS` :

| Mesure | Contenu | Exemple (un t-shirt, sauf mention) |
|---|---|---|
| `103` | Droit normal, tous pays (`1011`) | 12 % |
| `142` | Taux réduit par pays ou groupe de pays | 0 % pour le Royaume-Uni, 9,6 % pour le groupe `2020` |
| `107` | Forfait de 3 € | |
| `800` | Frais de traitement de 2 € | |
| `551` à `554`, `695` | Antidumping, droits compensateurs et additionnels | 79 % sur la porcelaine chinoise |

Un taux réduit demande une preuve d'origine que le particulier a rarement : le droit normal reste le
calcul prudent.

Les pays de chaque groupe (`2020`, `2005`…) se lisent dans l'API ouverte du tarif d'Irlande du Nord,
qui applique celui de l'UE [12]. Les 59 pays et groupes relevés dans RITA sur un smartphone et un
t-shirt y sont tous. Le droit normal n'en a pas besoin : à ne stocker que si on propose un jour les taux réduits.

### Monaco

Monaco fait partie du territoire douanier de l'UE [11] : les données de référence le classent dans
l'UE. Une base remplie avant peut encore le classer hors UE, à corriger dans `origins`.

## Ce que l'ancien simulateur fait de travers

`ParcelCalculationService.ts` lit les mêmes seuils et frais que le nouveau calcul, mais garde ses erreurs
jusqu'à ce qu'il passe par lui. La nouvelle route `/simulator/estimate` corrige ces points :

1. Les seuils sont comparés au total avec livraison, au lieu du prix des articles.
2. Les 10 € de Chronopost sont refusés quand l'expéditeur est un particulier. La condition porte sur
   le destinataire.
3. Aucuns frais de transporteur ne sont comptés pour un colis hors UE.
4. Un colis sous le seuil est annoncé « non taxé » avec un montant non nul.
5. Colissimo est compté 5 €, sans dire que c'est le tarif du paiement en ligne.
6. Un achat par Chronopost au-delà de 22 € est annoncé « peut-être taxé ». Aucune source ne le dit.

## Sources

1. [Douane, note 21000101, avril 2025](https://www.edouane.com/wp-content/uploads/2025/04/7576.pdf)
2. [Douane, franchise à 400 €, 31 mars 2023](https://www.douane.gouv.fr/actualites/colis-postaux-le-montant-de-la-franchise-passe-400-euros)
3. [Douane, colis envoyé par un particulier, 13 mai 2024](https://www.douane.gouv.fr/fiche/recevoir-un-colis-envoye-par-un-particulier)
4. [La Poste, exonération entre particuliers, sans date](https://aide.laposte.fr/contenu/entre-l-hexagone-et-l-outre-mer-de-particulier-a-particulier-puis-je-etre-exonere-des-droits-et-taxes-a-l-importation)
5. [Douane, frais de douane d'un colis, 6 novembre 2025](https://www.douane.gouv.fr/fiche/black-friday-soldes-anticiper-les-frais-de-douane-dun-colis)
6. [Douane, colis postaux en Guyane, 22 novembre 2019](https://www.douane.gouv.fr/fiche/foire-aux-questions-les-colis-postaux-en-guyane)
7. [La Poste, frais de gestion vers les DOM](https://www.laposte.fr/ecom/occ/smartedit/medias/sys_master/images/h4f/hed/11859404161054/Frais-de-gestion-pour-les-envois-vers-les-DOM/Frais-de-gestion-pour-les-envois-vers-les-DOM.pdf)
8. [La Poste, cahier des tarifs, 1er avril 2026](https://www.laposte.fr/ecom/occ/smartedit/medias/sys_master/pdf/h0d/ha4/31034407256094/2026-04-07_Particuliers-FM/2026-04-07-Particuliers-FM.pdf)
9. RITA, mesure `107`, renvoi TM01066, règlement R0382/26, lu le 24 décembre 2026
10. [Douane, petits colis, 2026](https://www.douane.gouv.fr/petits-colis-ce-qui-change-pour-vos-achats-en-ligne)
11. [Commission européenne, le marché de l'UE](https://trade.ec.europa.eu/access-to-markets/fr/content/le-marche-de-lue)
12. [Tarif d'Irlande du Nord, zones géographiques](https://www.trade-tariff.service.gov.uk/xi/api/v2/geographical_areas)
13. [Douane, 10 questions pour importer dans un DOM, janvier 2018](https://douane.gouv.fr/sites/default/files/2018-11/10-questions-import-dom.pdf)
