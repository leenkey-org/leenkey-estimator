# Type annoncé : factures et justificatifs de travaux

Le fichier peut regrouper plusieurs factures, devis signés, attestations ou procès-verbaux de réception.

À extraire dans `key_facts` : pour chaque facture ou justificatif (12 lignes au plus, les plus récents et les plus importants d'abord), la nature des travaux telle qu'écrite, la date de la facture ou de la fin des travaux, l'entreprise qui les a réalisés, le montant total tel qu'écrit (en précisant HT ou TTC quand le document le dit), les garanties ou assurances mentionnées (garantie décennale, biennale, attestation d'assurance) avec leur date quand elle figure.

Distingue ce qui est une facture de ce qui n'est qu'un devis : un devis ne prouve pas que les travaux ont été réalisés, dis « devis » dans le libellé. Quand le fichier contient plus de justificatifs que tu ne peux en citer, dis-le dans les résumés.

Points d'attention : un devis sans facture, une facture sans date ou sans montant lisible, une réserve écrite à la réception des travaux, une garantie dont le document indique la fin.

Ne recopie ni le nom du client, ni son adresse, ni les coordonnées bancaires de l'entreprise. Tu ne dis pas si les travaux sont conformes, déclarés ou couverts par une garantie en cours : tu rapportes ce qui est écrit.

`public_facts` : aucun, rends `{}`.
