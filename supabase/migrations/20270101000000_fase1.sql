-- Aconchego · Fase 1: famílias, filhos, mídia e consentimento.
-- Regra de ouro: toda linha com conteúdo tem family_id e toda política passa por is_member().

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- tipos
create type member_role   as enum ('admin', 'coadmin', 'family');
create type member_status as enum ('pending', 'active', 'removed');
create type media_kind    as enum ('photo', 'video');
create type media_status  as enum ('uploading', 'pending_approval', 'ready');
create type date_source   as enum ('exif', 'file', 'manual');

-- ---------------------------------------------------------------- tabelas
create table profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  name        text not null default '' check (char_length(name) <= 80),
  created_at  timestamptz not null default now()
);

create table consents (
  user_id     uuid not null references auth.users(id) on delete cascade,
  version     text not null,
  accepted_at timestamptz not null default now(),
  primary key (user_id, version)
);

create table families (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 80),
  owner_id    uuid not null references auth.users(id),
  created_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

create table family_members (
  family_id   uuid not null references families(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        member_role   not null default 'family',
  status      member_status not null default 'pending',
  -- padrão para novos convidados: só ver, curtir e comentar
  can_share      boolean not null default false,
  can_download   boolean not null default false,
  can_screenshot boolean not null default false,  -- também libera a versão web
  can_upload     boolean not null default false,
  upload_needs_approval boolean not null default true,
  watermark      boolean not null default false,
  joined_at   timestamptz not null default now(),
  primary key (family_id, user_id)
);

-- Conexão com o Google Drive. Nenhum usuário lê esta tabela: só o servidor (service_role).
create table family_drive (
  family_id        uuid primary key references families(id) on delete cascade,
  google_email     text,
  folder_id        text not null,
  refresh_token_enc text not null,          -- AES-GCM, chave só no servidor
  connected_by     uuid not null references auth.users(id),
  connected_at     timestamptz not null default now()
);

create table children (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references families(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 60),
  birth_date  date,
  due_date    date,                          -- para fotos da gestação
  created_at  timestamptz not null default now(),
  check (birth_date is not null or due_date is not null)
);

create table media (
  id              uuid primary key default gen_random_uuid(),
  family_id       uuid not null references families(id) on delete cascade,
  uploader_id     uuid not null references auth.users(id),
  kind            media_kind   not null default 'photo',
  status          media_status not null default 'uploading',
  sha256          text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  mime            text not null default 'image/jpeg',
  taken_at        timestamptz not null,
  taken_at_source date_source not null,
  width           int,
  height          int,
  duration_s      numeric,
  drive_id_original text,
  drive_id_display  text,
  drive_id_thumb    text,
  created_at      timestamptz not null default now(),
  deleted_at      timestamptz,
  unique (family_id, sha256)                 -- aviso de duplicado
);
create index media_family_taken on media (family_id, taken_at desc) where deleted_at is null;

create table media_children (
  media_id    uuid not null references media(id) on delete cascade,
  child_id    uuid not null references children(id) on delete cascade,
  family_id   uuid not null references families(id) on delete cascade,
  primary key (media_id, child_id)
);
create index media_children_child on media_children (child_id);

-- ---------------------------------------------------------------- funções de acesso
create function is_member(f uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from family_members
   where family_id = f and user_id = auth.uid() and status = 'active');
$$;

create function is_admin(f uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from family_members
   where family_id = f and user_id = auth.uid() and status = 'active'
     and role in ('admin', 'coadmin'));
$$;

create function can(f uuid, perm text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from family_members m
   where m.family_id = f and m.user_id = auth.uid() and m.status = 'active'
     and (m.role in ('admin', 'coadmin')
          or (perm = 'upload'     and m.can_upload)
          or (perm = 'download'   and m.can_download)
          or (perm = 'share'      and m.can_share)
          or (perm = 'screenshot' and m.can_screenshot)));
$$;

-- ---------------------------------------------------------------- RLS
alter table profiles       enable row level security;
alter table consents       enable row level security;
alter table families       enable row level security;
alter table family_members enable row level security;
alter table family_drive   enable row level security;
alter table children       enable row level security;
alter table media          enable row level security;
alter table media_children enable row level security;

-- perfil: o próprio, e os de quem está na mesma família
create policy profiles_select on profiles for select using (
  id = auth.uid() or exists (
    select 1 from family_members a join family_members b on a.family_id = b.family_id
     where a.user_id = auth.uid() and a.status = 'active' and b.user_id = profiles.id));
create policy profiles_upsert on profiles for insert with check (id = auth.uid());
create policy profiles_update on profiles for update using (id = auth.uid()) with check (id = auth.uid());

create policy consents_own on consents for select using (user_id = auth.uid());
create policy consents_insert on consents for insert with check (user_id = auth.uid());

create policy families_select on families for select using (is_member(id) and deleted_at is null);
create policy families_update on families for update using (is_admin(id)) with check (is_admin(id));
-- criação só pela função create_family (que também cria o administrador)

create policy members_select on family_members for select using (is_member(family_id) or user_id = auth.uid());
create policy members_admin_update on family_members for update
  using (is_admin(family_id) and role <> 'admin') with check (is_admin(family_id) and role <> 'admin');

-- family_drive: sem políticas = nenhum acesso para anon/authenticated
revoke all on family_drive from anon, authenticated;

create policy children_select on children for select using (is_member(family_id));
create policy children_insert on children for insert with check (is_admin(family_id));
create policy children_update on children for update using (is_admin(family_id)) with check (is_admin(family_id));
create policy children_delete on children for delete using (is_admin(family_id));

create policy media_select on media for select using (
  is_member(family_id) and deleted_at is null
  and (status = 'ready' or uploader_id = auth.uid() or is_admin(family_id)));
-- inserção e conclusão só pelas funções begin_upload / servidor; edição de data por set_taken_at

create policy media_children_select on media_children for select using (is_member(family_id));

-- ---------------------------------------------------------------- funções do app
create function create_family(p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare fid uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from consents where user_id = auth.uid()) then
    raise exception 'consent_required';
  end if;
  insert into families (name, owner_id) values (p_name, auth.uid()) returning id into fid;
  insert into family_members (family_id, user_id, role, status, can_share, can_download,
                              can_screenshot, can_upload, upload_needs_approval)
  values (fid, auth.uid(), 'admin', 'active', true, true, true, true, false);
  return fid;
end $$;

-- Reserva a mídia antes do envio. Devolve {duplicate, media_id}.
create function begin_upload(
  p_family uuid, p_sha256 text, p_taken_at timestamptz, p_source date_source,
  p_kind media_kind, p_mime text, p_children uuid[],
  p_width int default null, p_height int default null, p_duration numeric default null
) returns json
language plpgsql security definer set search_path = public as $$
declare mid uuid; existing uuid;
begin
  if not can(p_family, 'upload') then raise exception 'forbidden'; end if;
  if coalesce(array_length(p_children, 1), 0) = 0 then raise exception 'child_required'; end if;
  if exists (select 1 from unnest(p_children) c
              where not exists (select 1 from children where id = c and family_id = p_family)) then
    raise exception 'child_not_in_family';
  end if;

  select id into existing from media where family_id = p_family and sha256 = p_sha256;
  if existing is not null then
    -- mesma foto já existe: se for do mesmo envio interrompido, retoma; senão é duplicada
    if exists (select 1 from media where id = existing and status = 'uploading' and uploader_id = auth.uid()) then
      return json_build_object('duplicate', false, 'media_id', existing, 'resumed', true);
    end if;
    return json_build_object('duplicate', true, 'media_id', existing);
  end if;

  insert into media (family_id, uploader_id, kind, sha256, mime, taken_at, taken_at_source, width, height, duration_s)
  values (p_family, auth.uid(), p_kind, p_sha256, p_mime, p_taken_at, p_source, p_width, p_height, p_duration)
  returning id into mid;
  insert into media_children (media_id, child_id, family_id)
    select mid, c, p_family from unnest(p_children) c;
  return json_build_object('duplicate', false, 'media_id', mid);
end $$;

-- Chamada só pelo servidor (service_role) depois de validar os arquivos no Drive.
create function complete_upload(p_media uuid, p_original text, p_display text, p_thumb text)
returns void language plpgsql security definer set search_path = public as $$
declare m media;
begin
  select * into m from media where id = p_media for update;
  if m.id is null then raise exception 'not_found'; end if;
  update media set drive_id_original = p_original, drive_id_display = p_display, drive_id_thumb = p_thumb,
    status = case
      when exists (select 1 from family_members fm where fm.family_id = m.family_id and fm.user_id = m.uploader_id
                    and fm.role = 'family' and fm.upload_needs_approval) then 'pending_approval'::media_status
      else 'ready'::media_status end
  where id = p_media;
end $$;
revoke execute on function complete_upload(uuid, text, text, text) from public, anon, authenticated;

create function set_taken_at(p_media uuid, p_taken_at timestamptz) returns void
language plpgsql security definer set search_path = public as $$
begin
  update media set taken_at = p_taken_at, taken_at_source = 'manual'
   where id = p_media and deleted_at is null
     and (is_admin(family_id) or (uploader_id = auth.uid() and is_member(family_id)));
  if not found then raise exception 'forbidden'; end if;
end $$;

create function set_media_children(p_media uuid, p_children uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare f uuid;
begin
  select family_id into f from media where id = p_media and deleted_at is null;
  if f is null or not (is_admin(f) or exists (select 1 from media where id = p_media and uploader_id = auth.uid() and is_member(f))) then
    raise exception 'forbidden';
  end if;
  if coalesce(array_length(p_children, 1), 0) = 0 then raise exception 'child_required'; end if;
  if exists (select 1 from unnest(p_children) c where not exists (select 1 from children where id = c and family_id = f)) then
    raise exception 'child_not_in_family';
  end if;
  delete from media_children where media_id = p_media;
  insert into media_children (media_id, child_id, family_id) select p_media, c, f from unnest(p_children) c;
end $$;

create function delete_media(p_media uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update media set deleted_at = now()
   where id = p_media and deleted_at is null
     and (is_admin(family_id) or (uploader_id = auth.uid() and is_member(family_id)));
  if not found then raise exception 'forbidden'; end if;
end $$;

-- Usada pelo servidor para saber se a família já conectou o Drive, sem expor o token.
create function family_drive_connected(f uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_member(f) and exists (select 1 from family_drive where family_id = f);
$$;

grant usage on schema public to anon, authenticated;
grant select, insert, update on profiles, consents to authenticated;
grant select, update on families, family_members to authenticated;
grant select, insert, update, delete on children to authenticated;
grant select on media, media_children to authenticated;
grant execute on function is_member(uuid), is_admin(uuid), can(uuid, text), create_family(text),
  begin_upload(uuid, text, timestamptz, date_source, media_kind, text, uuid[], int, int, numeric),
  set_taken_at(uuid, timestamptz), set_media_children(uuid, uuid[]), delete_media(uuid),
  family_drive_connected(uuid) to authenticated;
