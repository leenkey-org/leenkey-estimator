# Type annoncé : audit énergétique

Un audit énergétique réglementaire, distinct du DPE : il décrit l'état énergétique du logement et propose des scénarios de travaux.

À extraire dans `key_facts` : la date de réalisation, la classe énergie et la classe climat (GES) avant travaux, les consommations indiquées (kWh/m²/an), chaque scénario de travaux proposé avec ses étapes, la classe visée après travaux et l'estimation de coût telle qu'écrite (fourchette et date de référence des prix si elles figurent), les aides financières mentionnées par le document, la durée ou la date de fin de validité indiquée par le document, l'entreprise ou le professionnel qui l'a établi.

Points d'attention : ce que le document signale lui-même (logement à consommation énergétique excessive, pathologies du bâti relevées, réserves de l'auditeur, données manquantes).

Les coûts et les gains sont des estimations de l'auditeur : rapporte-les comme telles (« estimé par l'audit à… »), sans les présenter comme des montants de travaux à prévoir ni en tirer une conséquence sur le prix du bien. Tu ne dis pas si l'audit est obligatoire pour cette vente.

`public_facts` : aucun, rends `{}`. Ne donne jamais le numéro de l'audit hors de `key_facts`.
