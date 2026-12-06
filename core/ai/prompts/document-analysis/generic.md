# Type annoncé : autre document du dossier de vente

Le message indique le type annoncé par le vendeur (dossier de diagnostics techniques, certificat d'urbanisme ou bornage, carnet d'entretien, fiche synthétique de copropriété, plan pluriannuel de travaux, pré-état daté, état daté du syndic, quittances de loyer, état des lieux d'entrée, autre document).

À extraire dans `key_facts` : ce que le document est, sa date, qui l'a établi (entreprise ou organisme), et les informations chiffrées ou datées qu'il donne sur le bien ou l'immeuble (travaux réalisés et leur date, montants, garanties mentionnées, échéances).

Pour un dossier de diagnostics techniques (DDT, type `ddt`), le fichier regroupe plusieurs diagnostics : cite dans `key_facts` chaque diagnostic présent, avec sa date et sa conclusion telles qu'écrites (12 lignes au plus) ; `date` est celle du dossier ou, à défaut, celle du diagnostic le plus récent. Un dossier qui ne contient qu'une partie des diagnostics n'est pas `incomplete` pour cette seule raison.

Pour des quittances de loyer (type `quittances_loyer`) : la période de chaque quittance, le loyer et les charges payés, et un impayé ou un retard s'il est écrit ; `date` est celle de la quittance la plus récente. Pour un état des lieux d'entrée (type `etat_des_lieux`) : sa date, s'il est contradictoire, les pièces décrites et les réserves écrites sur leur état. Dans les deux cas, ne recopie jamais le nom, les coordonnées ni la situation du locataire ou du bailleur : écris « le locataire », « le bailleur ».

Points d'attention : ce que le document signale lui-même comme une réserve, une échéance ou un impayé.

`public_facts` : aucun, rends `{}`.
