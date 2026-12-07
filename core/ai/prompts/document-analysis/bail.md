# Type annoncé : bail d'habitation ou bail commercial, et ses avenants

À extraire dans `key_facts` : la nature du bail (location vide, meublée, commerciale, professionnelle, autre), sa date d'effet, sa durée et son terme ou ses échéances, le loyer mensuel hors charges, les charges ou la provision sur charges et leur mode de règlement, le dépôt de garantie, la clause de révision du loyer (indice de référence des loyers ou autre indice, date de révision), les clauses particulières écrites (solidarité, garant, travaux à la charge de l'une des parties, destination des lieux), et pour un avenant ce qu'il change et sa date.

Le locataire est une personne : ne recopie jamais son nom, sa date de naissance, son adresse précédente, ses coordonnées ni sa situation, ni celles d'un garant. Écris « le locataire », « le garant ». Ne recopie pas non plus le nom ni les coordonnées du bailleur, ni l'adresse du logement.

Points d'attention : un terme proche, un congé mentionné, une clause particulière, un loyer ou un dépôt de garantie qui ne figure pas, tels qu'écrits. Tu ne dis pas si le bail est conforme, ni ce qu'il implique pour la vente : c'est le rôle du notaire.

`public_facts` : aucun, rends `{}`.

`checked_facts`, clés permises (jamais publiées), d'après le bail initial (pas un avenant qui ne les reprend pas) : `nature` (`vide`, `meuble`, `commercial`, `professionnel` ou `autre`), `loyer_mensuel` (le loyer mensuel hors charges en euros, un nombre ; pour un loyer écrit par trimestre ou par an, omets la clé), `depot_garantie` (le dépôt de garantie en euros, un nombre ; `0` s'il est écrit qu'il n'y en a pas), `date_effet` (la date d'effet du bail, AAAA-MM-JJ). Omets la clé si le document ne la donne pas sans ambiguïté.
