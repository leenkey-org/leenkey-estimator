-- Deletion of a card of the FAQ of the assistant from the back office
-- (DECISIONS.md 2026-12-04, asked by Cédric): « Supprimer » on a card of the
-- tab « Base de connaissances » of /admin/assistant. The team already deletes
-- from knowledge_base under its RLS (knowledge_base_admin); audit_log is
-- written by security definer functions only, hence this function: the card
-- deleted and the line of audit_log in one transaction. No policy changed.
-- A card still in its file of supabase/seed/knowledge/ comes back at the next
-- import of that file (admin_knowledge_import, kb:import).

create function public.admin_knowledge_delete(p_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_card record;
begin
  if not public.is_admin() then
    raise exception 'admin_knowledge_delete: admin only' using errcode = '42501';
  end if;
  delete from public.knowledge_base k
   where k.id = p_id
  returning k.question, k.category, k.source_file into v_card;
  if not found then
    raise exception 'admin_knowledge_delete: no such card' using errcode = 'P0002';
  end if;
  perform public.audit('knowledge.deleted', 'knowledge_base', p_id,
                       jsonb_build_object('question', v_card.question,
                                          'category', v_card.category,
                                          'file', v_card.source_file));
end;
$$;

revoke execute on function public.admin_knowledge_delete(uuid) from public, anon;
grant execute on function public.admin_knowledge_delete(uuid) to authenticated;
