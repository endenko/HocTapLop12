-- Run after v4-learning.sql. Existing classes need no backfill:
-- a missing reportViewerIds field means no delegated access.
begin;

do $$
begin
 if to_regprocedure('ict12_private.scoped_check_v4(text,text,text,jsonb)') is null then
  alter function ict12_private.scoped_check(text,text,text,jsonb) rename to scoped_check_v4;
 end if;
end;
$$;

create or replace function ict12_private.scoped_check(p_actor text, p_collection text, p_id text, p_doc jsonb)
returns void language plpgsql stable set search_path = '' as $$
declare previous_viewers jsonb;
begin
 perform ict12_private.scoped_check_v4(p_actor,p_collection,p_id,p_doc);
 if p_collection='classes' then
  select data->'reportViewerIds' into previous_viewers
    from ict12_private.documents where collection='classes' and id=p_id;
  if coalesce(previous_viewers,'[]'::jsonb) is distinct from coalesce(p_doc->'reportViewerIds','[]'::jsonb) then
   raise exception 'Only administrators can change class report access.' using errcode='42501';
  end if;
 end if;
end;
$$;

revoke all on function ict12_private.scoped_check_v4(text,text,text,jsonb) from public,anon,authenticated;
revoke all on function ict12_private.scoped_check(text,text,text,jsonb) from public,anon,authenticated;

commit;
