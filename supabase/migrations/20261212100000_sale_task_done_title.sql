-- Audit UX P-04, wording of Cédric (DECISIONS.md 2026-12-10): the price task
-- of « Préparer ma vente » (Accompagné, Sérénité) no longer says that the
-- advisor sets the price strategy (DECISIONS.md 2026-11-20, loi Hoguet). To
-- do: « Définir mon prix de mise en vente »; done: « Prix de mise en vente
-- fixé par le vendeur ». A task can now say what was done once ticked
-- (done_title, null: its title). Reference data: the row is updated here so
-- that every base gets it (supabase/seed/02_sale_steps.sql says the same for
-- a new base). Readable as the rest of the table (grant select on the table,
-- policy sale_step_tasks_select): no permission changes.

alter table public.sale_step_tasks add column done_title text;

comment on column public.sale_step_tasks.done_title is
  'Label of the task once done, instead of title (null: title).';

update public.sale_step_tasks
set title = 'Définir mon prix de mise en vente',
    done_title = 'Prix de mise en vente fixé par le vendeur'
where code = 'price_strategy';
