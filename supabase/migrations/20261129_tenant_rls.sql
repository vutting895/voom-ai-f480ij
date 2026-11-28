-- Batch 1 security migration: tenant isolation for VOOM memory/document data.
-- Existing rows without an owner_id intentionally become inaccessible under RLS.
-- Backfill ownership only after a verified owner mapping; never assign rows to a default user.
begin;

alter table public.voom_memories
  add column if not exists owner_id uuid references auth.users(id) on delete cascade;
alter table public.voom_documents
  add column if not exists owner_id uuid references auth.users(id) on delete cascade;

create index if not exists voom_memories_owner_id_idx on public.voom_memories(owner_id);
create index if not exists voom_documents_owner_id_idx on public.voom_documents(owner_id);
create index if not exists voom_document_chunks_document_id_idx on public.voom_document_chunks(document_id);

drop policy if exists "Allow all" on public.voom_memories;
drop policy if exists "Allow all" on public.voom_documents;
drop policy if exists "Allow all" on public.voom_document_chunks;
drop policy if exists voom_memories_owner_access on public.voom_memories;
drop policy if exists voom_documents_owner_access on public.voom_documents;
drop policy if exists voom_document_chunks_owner_access on public.voom_document_chunks;

create policy voom_memories_owner_access
  on public.voom_memories for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy voom_documents_owner_access
  on public.voom_documents for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy voom_document_chunks_owner_access
  on public.voom_document_chunks for all to authenticated
  using (
    exists (
      select 1 from public.voom_documents d
      where d.id = voom_document_chunks.document_id
        and d.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.voom_documents d
      where d.id = voom_document_chunks.document_id
        and d.owner_id = auth.uid()
    )
  );

revoke all on public.voom_memories, public.voom_documents, public.voom_document_chunks from anon;
grant select, insert, update, delete
  on public.voom_memories, public.voom_documents, public.voom_document_chunks
  to authenticated;

revoke all on function public.match_memories(vector, double precision, integer) from public, anon;
revoke all on function public.match_document_chunks(vector, double precision, integer) from public, anon;
grant execute on function public.match_memories(vector, double precision, integer) to authenticated;
grant execute on function public.match_document_chunks(vector, double precision, integer) to authenticated;

commit;
