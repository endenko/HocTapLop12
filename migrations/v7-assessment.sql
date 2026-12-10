-- Apply after v6-final.sql. Legacy documents and published snapshots stay in place.
begin;
create index if not exists documents_assessment_room_idx
  on ict12_private.documents ((data->>'roomId'), (data->>'status'))
  where collection='attempts' and data->>'mode'='official' and data->>'schemaVersion'='2';

create or replace function ict12_private.guard_assessment()
returns trigger language plpgsql set search_path='' as $$
declare
  doc jsonb := new.data;
  prior jsonb;
  room jsonb;
  exam jsonb;
  changed_user text;
begin
  if tg_op='UPDATE' then prior:=old.data; end if;
  if new.collection='assignments' and doc->>'schemaVersion'='2' and doc ? 'examSnapshot' then
    if (prior is null or prior->>'status' in ('scheduled','waiting')) and doc->>'status'<>'cancelled' then
      select data into exam from ict12_private.documents
        where collection='exams' and id=doc->>'examId' for share;
      if exam->>'status' is distinct from 'published' or
         ((exam->>'ownerId'=doc->>'ownerId' or coalesce(exam->'sharedTeacherIds','[]'::jsonb) ? (doc->>'ownerId')) is not true) then
        raise exception 'Đề đã bị thu hồi hoặc lưu trữ.' using errcode='PT409';
      end if;
      if (prior is null or doc->'examSnapshot' is distinct from prior->'examSnapshot') and
         doc->>'examVersion' is distinct from exam->>'examVersion' then
        raise exception 'Phiên bản đề vừa thay đổi.' using errcode='PT409';
      end if;
    end if;
    if prior->>'status' in ('active','finished','published','cancelled')
       and doc->'examSnapshot' is distinct from prior->'examSnapshot' then
      raise exception 'Phiên bản đề của phòng đã khóa.' using errcode='PT409';
    end if;
    if doc->>'status' in ('finished','published') and doc->>'stoppedAt' is null and exists(
      select 1 from ict12_private.documents where collection='attempts' and data->>'mode'='official'
        and data->>'schemaVersion'='2' and data->>'roomId'=new.id and data->>'status'='active') then
      raise exception 'Phòng còn bài đang làm.' using errcode='PT409';
    end if;
    if doc->>'status'='published' and exists(
      select 1 from ict12_private.documents where collection='attempts' and data->>'mode'='official'
        and data->>'schemaVersion'='2' and data->>'roomId'=new.id and data->>'status'='active') then
      raise exception 'Cần khóa bài trước khi công bố.' using errcode='PT409';
    end if;
    if prior is not null and doc->'extensions' is distinct from prior->'extensions' then
      for changed_user in select key from pg_catalog.jsonb_each(coalesce(doc->'extensions','{}'::jsonb))
        where doc->'extensions'->key is distinct from prior->'extensions'->key
      loop
        if exists(select 1 from ict12_private.documents where collection='attempts' and data->>'mode'='official'
          and data->>'schemaVersion'='2' and data->>'roomId'=new.id and data->>'userId'=changed_user) then
          raise exception 'Học sinh vừa bắt đầu. Hãy bù giờ trên bài đang làm.' using errcode='PT409';
        end if;
      end loop;
    end if;
  elsif new.collection='attempts' and doc->>'mode'='official' and doc->>'schemaVersion'='2' and doc ? 'questions' then
    select data into room from ict12_private.documents
      where collection='assignments' and id=doc->>'roomId' for share;
    if prior is not null and prior->>'status' is distinct from 'active' then
      raise exception 'Bài kiểm tra đã khóa.' using errcode='PT409';
    end if;
    if doc->>'status'='active' and (
      room->>'status' is distinct from 'active' or
      extract(epoch from pg_catalog.clock_timestamp())*1000 >= (coalesce(prior,doc)->>'deadlineAt')::bigint) then
      raise exception 'Phòng đã đóng hoặc bài đã hết thời gian.' using errcode='PT409';
    end if;
    if prior is null and (doc->>'status' is distinct from 'active' or
       (doc->>'deadlineAt')::bigint is distinct from (room->>'endsAt')::bigint+
           coalesce((room->'extensions'->>(doc->>'userId'))::bigint,0)) then
      raise exception 'Thời gian của bài vừa thay đổi.' using errcode='PT409';
    end if;
    if doc->>'status'='submitted' and room->>'status'='cancelled' then
      raise exception 'Phòng đã hủy.' using errcode='PT409';
    end if;
  end if;
  return new;
end;$$;
revoke all on function ict12_private.guard_assessment() from public,anon,authenticated;
drop trigger if exists guard_assessment on ict12_private.documents;
create trigger guard_assessment before insert or update on ict12_private.documents
  for each row execute function ict12_private.guard_assessment();
commit;
