-- Security audit of 2026-12-10 (avenant n° 2, docs/SECURITE.md « Audit du
-- 2026-12-10 »). Replayable: create or replace, drop ... if exists.
--
-- Finding S-01: the file of an identity document could be read by the team
-- without its opening being written in audit_log. The route
-- /documents/identite/[id] writes « identity.opened » (identity_document_opened)
-- before it asks for the signed URL, but the storage policy
-- documents_identity_select let any admin session read the object directly
-- through the storage API (download, or a signed URL asked without the
-- route): an opening with no line, against CLAUDE.md section 7 (« L'ouverture
-- d'un fichier par l'équipe est tracée (identity.opened) »).
--
-- Now the team reads the file of an identity document only:
-- - within 10 minutes (the life of the signed URL of the route) after its own
--   « identity.opened » line for that document, written by
--   identity_document_opened; or
-- - once the document reached its end (checked, refused or withdrawn): the
--   file is then to be deleted, and the storage service reads the object
--   under the same policies before it deletes it (documents_identity_delete_ended).
-- The buyer reads their own files as before. No other policy changes; nothing
-- is widened.

-- The team member who asks has written « identity.opened » for the document
-- of this file within the last 10 minutes. Security definer: audit_log and
-- identity_documents are read for the check only (the function says no to
-- whoever is not of the team).
create or replace function public.identity_file_opened_by_me(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin()
     and exists (
       select 1
         from public.identity_documents d
         join public.audit_log a
           on a.entity = 'identity_document' and a.entity_id = d.id
        where d.storage_path = p_name
          and a.action = 'identity.opened'
          and a.actor_id = auth.uid()
          and a.created_at > now() - interval '10 minutes');
$$;

revoke execute on function public.identity_file_opened_by_me(text) from public, anon;
grant execute on function public.identity_file_opened_by_me(text) to authenticated;

drop policy if exists documents_identity_select on storage.objects;
create policy documents_identity_select on storage.objects
  for select to authenticated
  using (bucket_id = 'documents'
         and (public.identity_file_buyer(name) = auth.uid()
              or (public.identity_file_buyer(name) is not null
                  and public.is_admin()
                  and (public.identity_file_opened_by_me(name)
                       or public.identity_file_ended(name)))));
