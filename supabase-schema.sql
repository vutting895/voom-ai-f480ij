-- VOOM AI Supabase schema (tenant-isolated).
-- Apply the migration in supabase/migrations for existing installations.
create extension if not exists vector;

create table if not exists public.voom_memories (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  content text not null,
  embedding vector(768),
  created_at timestamptz default now()
);

create table if not exists public.voom_documents (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  filename text not null,
  content text,
  created_at timestamptz default now()
);

create table if not exists public.voom_document_chunks (
  id uuid primary key,
  document_id uuid not null references public.voom_documents(id) on delete cascade,
  content text not null,
  embedding vector(768)
);

create index if not exists voom_memories_embedding_idx
  on public.voom_memories using ivfflat (embedding vector_cosine_ops) with (lists = 100);
create index if not exists voom_chunks_embedding_idx
  on public.voom_document_chunks using ivfflat (embedding vector_cosine_ops) with (lists = 100);
create index if not exists voom_memories_owner_id_idx on public.voom_memories(owner_id);
create index if not exists voom_documents_owner_id_idx on public.voom_documents(owner_id);
create index if not exists voom_document_chunks_document_id_idx on public.voom_document_chunks(document_id);

create or replace function public.match_memories(
  query_embedding vector(768),
  match_threshold float,
  match_count int
)
returns table (id uuid, content text, similarity float)
language sql stable security invoker
set search_path = public
as $$
  select m.id, m.content,
         1 - (m.embedding <=> query_embedding) as similarity
  from public.voom_memories m
  where 1 - (m.embedding <=> query_embedding) > match_threshold
  order by m.embedding <=> query_embedding
  limit match_count;
$$;

create or replace function public.match_document_chunks(
  query_embedding vector(768),
  match_threshold float,
  match_count int
)
returns table (id uuid, document_id uuid, content text, similarity float)
language sql stable security invoker
set search_path = public
as $$
  select c.id, c.document_id, c.content,
         1 - (c.embedding <=> query_embedding) as similarity
  from public.voom_document_chunks c
  join public.voom_documents d on d.id = c.document_id
  where d.owner_id = auth.uid()
    and 1 - (c.embedding <=> query_embedding) > match_threshold
  order by c.embedding <=> query_embedding
  limit match_count;
$$;

alter table public.voom_memories enable row level security;
alter table public.voom_documents enable row level security;
alter table public.voom_document_chunks enable row level security;

drop policy if exists "Allow all" on public.voom_memories;
drop policy if exists "Allow all" on public.voom_documents;
drop policy if exists "Allow all" on public.voom_document_chunks;
create policy voom_memories_owner_access on public.voom_memories for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy voom_documents_owner_access on public.voom_documents for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy voom_document_chunks_owner_access on public.voom_document_chunks for all to authenticated
  using (exists (select 1 from public.voom_documents d
    where d.id = voom_document_chunks.document_id and d.owner_id = auth.uid()))
  with check (exists (select 1 from public.voom_documents d
    where d.id = voom_document_chunks.document_id and d.owner_id = auth.uid()));

revoke all on public.voom_memories, public.voom_documents, public.voom_document_chunks from anon;
grant select, insert, update, delete
  on public.voom_memories, public.voom_documents, public.voom_document_chunks to authenticated;
revoke all on function public.match_memories(vector, double precision, integer) from public, anon;
revoke all on function public.match_document_chunks(vector, double precision, integer) from public, anon;
grant execute on function public.match_memories(vector, double precision, integer) to authenticated;
grant execute on function public.match_document_chunks(vector, double precision, integer) to authenticated;
