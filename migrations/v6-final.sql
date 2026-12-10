-- Apply once to an ICT12 test database that already has v5-class-access.
-- The original RPC, records and version counters are retained.
begin;
create or replace function ict12_private.p1_write(p_secret text, p_action text, p_collection text,
  p_id text, p_data jsonb, p_version integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor jsonb;
  previous jsonb;
  doc jsonb := p_data->'doc';
  actor_id text := p_data->>'actor';
  self_password boolean;
  room jsonb;
  exam jsonb;
begin
  if not exists(select 1 from ict12_private.config where secret_hash =
      pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_secret,'UTF8')),'hex')) then
    raise exception 'Truy cập bị từ chối.' using errcode='42501';
  end if;
  if p_action is distinct from 'p1_write' or p_id is null or doc->>'id' is distinct from p_id then
    raise exception 'Tác vụ không hợp lệ.' using errcode='42501';
  end if;
  -- Class membership and owner changes are exclusive with scoped writes.
  if p_collection in ('classes','users') then
    perform pg_catalog.pg_advisory_xact_lock(610261);
  else
    perform pg_catalog.pg_advisory_xact_lock_shared(610261);
  end if;
  select data into actor from ict12_private.documents where collection='users' and id=actor_id;
  if actor is null or coalesce((actor->>'locked')::boolean,false)
    or actor->>'sessionVersion' is distinct from p_data->>'sessionVersion' then
    raise exception 'Phiên đã hết hiệu lực.' using errcode='42501';
  end if;
  select data into previous from ict12_private.documents where collection=p_collection and id=p_id;
  if p_collection='users' then
    self_password := p_id=actor_id and previous is not null
      and (doc - array['password','sessionVersion'])=(previous - array['password','sessionVersion']);
    if not self_password then
      if actor->>'role' is distinct from 'admin' or coalesce(doc->>'role','') not in ('teacher','student')
        or (previous is not null and previous->>'role' is distinct from doc->>'role') then
        raise exception 'Không có quyền quản lý tài khoản.' using errcode='42501';
      end if;
      if doc->>'role'='student' and (previous is null or previous->>'className' is distinct from doc->>'className')
        and not exists(select 1 from ict12_private.documents where collection='classes' and data->>'name'=doc->>'className'
                       and not coalesce((data->>'disabled')::boolean,false)) then
        raise exception 'Lớp đã lưu trữ hoặc không tồn tại.' using errcode='42501';
      end if;
    end if;
  elsif p_collection='classes' then
    if actor->>'role' is distinct from 'admin' then raise exception 'Cần quyền quản trị.' using errcode='42501'; end if;
    if previous is not null and previous->>'name' is distinct from doc->>'name' then
      raise exception 'Không đổi tên lớp đã tạo.' using errcode='42501'; end if;
    if exists(select 1 from ict12_private.documents where collection='classes' and id<>p_id
        and lower(data->>'name')=lower(doc->>'name')) or (previous is null and exists(
        select 1 from ict12_private.documents where collection='users' and lower(data->>'className')=lower(doc->>'name'))) then
      raise exception 'Trùng tên lớp hoặc tên lớp đã gắn với tài khoản.' using errcode='PT409';
    end if;
    if doc->>'ownerId' is not null and previous->>'ownerId' is distinct from doc->>'ownerId'
      and not exists(select 1 from ict12_private.documents where collection='users' and id=doc->>'ownerId'
                 and data->>'role'='teacher' and not coalesce((data->>'locked')::boolean,false)) then
      raise exception 'Giáo viên không khả dụng.' using errcode='42501'; end if;
  elsif p_collection='materials' then
    if actor->>'role' is distinct from 'teacher' or doc->>'ownerId' is distinct from actor_id
      or (previous is not null and (previous->>'ownerId' is distinct from actor_id or coalesce((previous->>'deleted')::boolean,false)))
      or jsonb_typeof(doc->'classNames') is distinct from 'array' or jsonb_array_length(doc->'classNames')=0
      or exists(select 1 from jsonb_array_elements_text(coalesce(previous->'classNames','[]'::jsonb) || (doc->'classNames')) as n
                where not ict12_private.owns_class(actor_id,n,true)) then
      raise exception 'Không có quyền với học liệu của lớp.' using errcode='42501'; end if;
  elsif p_collection='exams' then
    if actor->>'role' is distinct from 'teacher' or doc->>'ownerId' is distinct from actor_id
      or (previous is not null and previous->>'ownerId' is distinct from actor_id) then
      raise exception 'Chỉ chủ sở hữu được ghi đề.' using errcode='42501'; end if;
  elsif p_collection='assignments' then
    select data into exam from ict12_private.documents where collection='exams' and id=doc->>'examId';
    if actor->>'role'='student' then
      -- P2 verifies the join code/time. The only room field a student may change is their pending request.
      if previous is null or coalesce(previous->>'status','') not in ('scheduled','waiting','active')
        or previous->>'className' is distinct from actor->>'className'
        or (doc-'pendingUserIds') is distinct from (previous-'pendingUserIds')
        or doc->'pendingUserIds' is distinct from
           (coalesce(previous->'pendingUserIds','[]'::jsonb) || jsonb_build_array(actor_id)) then
        raise exception 'Yêu cầu vào phòng không hợp lệ.' using errcode='42501'; end if;
    elsif actor->>'role' is distinct from 'teacher' or doc->>'ownerId' is distinct from actor_id
      or (previous is not null and (previous->>'ownerId' is distinct from actor_id or previous->>'classId' is distinct from doc->>'classId'))
      or not exists(select 1 from ict12_private.documents where collection='classes' and id=doc->>'classId'
        and data->>'name'=doc->>'className' and data->>'ownerId'=actor_id and not coalesce((data->>'disabled')::boolean,false))
      or ((previous is null or coalesce(previous->>'status','scheduled') in ('scheduled','waiting')) and doc->>'status' is distinct from 'cancelled'
          and (exam is null or (exam->>'ownerId' is distinct from actor_id and not(coalesce(exam->'sharedTeacherIds','[]'::jsonb) ? actor_id)))) then
      raise exception 'Phòng hoặc đề nằm ngoài quyền tổ chức.' using errcode='42501'; end if;
  elsif p_collection='attempts' and doc->>'mode'='official' then
    select data into room from ict12_private.documents where collection='assignments' and id=doc->>'roomId';
    if room is null or doc->>'className' is distinct from room->>'className' or doc->>'classId' is distinct from room->>'classId'
      or (previous is not null and (previous->>'mode' is distinct from 'official'
        or previous->>'roomId' is distinct from doc->>'roomId' or previous->>'userId' is distinct from doc->>'userId'))
      or not exists(select 1 from ict12_private.documents where collection='users' and id=doc->>'userId'
        and data->>'role'='student' and data->>'className'=room->>'className')
      or ((actor->>'role'='teacher' and room->>'ownerId'=actor_id and ict12_private.owns_class(actor_id,room->>'className',true))
        or (actor->>'role'='student' and doc->>'userId'=actor_id and (coalesce(room->'approvedUserIds','[]'::jsonb) ? actor_id))) is not true then
      raise exception 'Không có quyền ghi lượt kiểm tra này.' using errcode='42501'; end if;
  elsif p_collection in ('attempts','progress') then
    if actor->>'role' is distinct from 'student' or doc->>'userId' is distinct from actor_id
      or doc->>'className' is distinct from actor->>'className'
      or (previous is not null and previous->>'userId' is distinct from actor_id)
      or not exists(select 1 from ict12_private.documents where collection='classes'
                    and data->>'name'=actor->>'className' and not coalesce((data->>'disabled')::boolean,false)) then
      raise exception 'Không có quyền ghi dữ liệu học tập.' using errcode='42501'; end if;
    if p_collection='attempts' and (doc->>'mode' is distinct from 'practice' or doc->>'roomId' is not null
      or doc->>'assignmentId' is not null or (previous is null and doc->>'status' is distinct from 'active')
      or (previous is not null and (previous->>'mode' is distinct from 'practice' or previous->>'status' is distinct from 'active'
        or (doc - array['status','answers','result','review','finishedAt']) is distinct from
           (previous - array['status','answers','result','review','finishedAt'])))) then
      raise exception 'Trạng thái lượt luyện đã thay đổi.' using errcode='PT409'; end if;
  else
    raise exception 'Collection không được hỗ trợ.' using errcode='42501';
  end if;
  return ict12_private.access(p_secret,'put',p_collection,p_id,doc,p_version);
end;$$;
revoke all on function ict12_private.p1_write(text,text,text,text,jsonb,integer) from public,anon,authenticated;
grant execute on function ict12_private.p1_write(text,text,text,text,jsonb,integer) to anon;
create or replace function public.ict12_p1_write(p_secret text, p_action text, p_collection text,
  p_id text, p_data jsonb, p_version integer default null)
returns jsonb language sql security invoker set search_path = '' as $$
  select ict12_private.p1_write(p_secret,p_action,p_collection,p_id,p_data,p_version)
$$;
revoke all on function public.ict12_p1_write(text,text,text,text,jsonb,integer) from public,anon,authenticated;
grant execute on function public.ict12_p1_write(text,text,text,text,jsonb,integer) to anon;
commit;
