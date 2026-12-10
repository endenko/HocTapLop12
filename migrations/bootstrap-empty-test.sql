-- Only for a NEW Supabase test project. An existing ict12_private schema stops the transaction.
begin;
create schema ict12_private;
revoke all on schema ict12_private from public,anon,authenticated;
grant usage on schema ict12_private to anon;
create table ict12_private.config(secret_hash text primary key);
create table ict12_private.documents(
  collection text not null,
  id text not null,
  data jsonb not null,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(collection,id),
  constraint documents_collection_check check(collection in
    ('users','sessions','exams','attempts','violations','rate','classes','assignments','preferences'))
);
alter table ict12_private.config enable row level security;
alter table ict12_private.documents enable row level security;
revoke all on ict12_private.config,ict12_private.documents from public,anon,authenticated;
-- v3-teacher.sql installs the private implementation immediately after this baseline.
create function public.ict12_access(p_secret text,p_action text,p_collection text,p_id text default '',
  p_data jsonb default '{}'::jsonb,p_version integer default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
  return ict12_private.access(p_secret,p_action,p_collection,p_id,p_data,p_version);
end;$$;
revoke all on function public.ict12_access(text,text,text,text,jsonb,integer) from public,anon,authenticated;
grant execute on function public.ict12_access(text,text,text,text,jsonb,integer) to anon;
commit;
