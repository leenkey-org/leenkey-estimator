-- A dispute in the co-ownership (Cédric, 2026-12-03; DECISIONS.md
-- 2026-12-04): « Litige en cours dans la copropriété : oui / non ».
--
-- 1. properties.coownership_dispute: what the seller says at step 2, in the
--    block « Charges et copropriété » (null: not said). Only for a property in
--    a co-ownership: properties_coownership clears it otherwise, whoever
--    writes. Written by the seller with step 2 (column grants of L1-04), read
--    as the rest of the row (owner and team), never public: public_listings
--    does not give it.
-- 2. What the analysis of the minutes of a general meeting reads (public fact
--    procedure_en_cours, lib/validations/document-analysis.ts) is compared
--    with it in the code (leenkey/sale-file/coownership-dispute.ts): nothing
--    in the base.
--
-- The file only adds a column and replaces the function of the trigger of
-- 20261126170000_coownership_energy_audit.sql (one line more); no policy nor
-- grant changes but the two grants of the new column.

alter table public.properties add column coownership_dispute boolean;

comment on column public.properties.coownership_dispute is
  'Dispute in progress in the co-ownership, said by the seller (null: not said). Only in a co-ownership. Not public.';

create or replace function public.properties_coownership() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.type = 'appartement' then
    new.is_coownership := true;
  elsif new.type = 'terrain' then
    new.is_coownership := false;
  end if;
  if not new.is_coownership then
    new.coownership_dispute := null;
  end if;
  return new;
end;
$$;

revoke execute on function public.properties_coownership() from public, anon, authenticated;

drop trigger properties_coownership on public.properties;
create trigger properties_coownership
  before insert or update of type, is_coownership, coownership_dispute
  on public.properties for each row execute function public.properties_coownership();

grant insert (coownership_dispute) on public.properties to authenticated;
grant update (coownership_dispute) on public.properties to authenticated;
