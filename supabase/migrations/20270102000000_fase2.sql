-- Aconchego · Fase 2: convites por link, aprovação, permissões por pessoa, curtidas,
-- comentários e avisos (no app e por notificação no celular).
-- Mesma regra de ouro: toda linha tem family_id e toda política passa por is_member().

-- ---------------------------------------------------------------- membros
alter table family_members
  add column can_comment     boolean not null default true,   -- novos convidados: ver, curtir e comentar
  add column relation        text check (char_length(relation) <= 40), -- "Avó", "Tio"...
  add column invite_id       uuid,
  add column requested_at    timestamptz not null default now(),
  add column approved_by     uuid references auth.users(id),
  add column notify_media    boolean not null default true,
  add column notify_comments boolean not null default true,
  add column notify_likes    boolean not null default true;

-- Mudanças em membros só pelas funções abaixo (regras de quem pode mudar quem ficam num lugar só).
drop policy members_admin_update on family_members;
revoke update on family_members from authenticated;

create or replace function can(f uuid, perm text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from family_members m
   where m.family_id = f and m.user_id = auth.uid() and m.status = 'active'
     and (m.role in ('admin', 'coadmin')
          or (perm = 'upload'     and m.can_upload)
          or (perm = 'download'   and m.can_download)
          or (perm = 'share'      and m.can_share)
          or (perm = 'screenshot' and m.can_screenshot)
          or (perm = 'comment'    and m.can_comment)));
$$;

-- ---------------------------------------------------------------- convites
create table invites (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references families(id) on delete cascade,
  token_hash  text not null unique,          -- só o hash; o link em si não fica guardado
  label       text check (char_length(label) <= 60), -- "Avós", "Tia Carla"...
  created_by  uuid not null references auth.users(id),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '7 days',
  max_uses    int not null default 10 check (max_uses between 1 and 50),
  uses        int not null default 0,
  revoked_at  timestamptz
);
alter table family_members add constraint family_members_invite_fk foreign key (invite_id) references invites(id) on delete set null;

-- ---------------------------------------------------------------- curtidas e comentários
create table media_likes (
  media_id   uuid not null references media(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  family_id  uuid not null references families(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (media_id, user_id)
);

create table comments (
  id         uuid primary key default gen_random_uuid(),
  media_id   uuid not null references media(id) on delete cascade,
  family_id  uuid not null references families(id) on delete cascade,
  author_id  uuid not null references auth.users(id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index comments_media on comments (media_id, created_at);

-- ---------------------------------------------------------------- avisos
create type notification_kind as enum ('new_media', 'comment', 'like', 'join_request', 'approved', 'media_pending', 'media_approved');

create table notifications (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references families(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade, -- quem recebe
  kind        notification_kind not null,
  actor_id    uuid references auth.users(id) on delete set null,
  media_id    uuid references media(id) on delete cascade,
  comment_id  uuid references comments(id) on delete cascade,
  count       int not null default 1,          -- "Ana enviou 12 fotos" vira um aviso só
  created_at  timestamptz not null default now(),
  read_at     timestamptz,
  pushed_at   timestamptz                      -- já enviado ao celular
);
create index notifications_user on notifications (user_id, created_at desc);
create index notifications_push on notifications (created_at) where pushed_at is null;

create table push_tokens (
  token      text primary key check (char_length(token) <= 200),
  user_id    uuid not null references auth.users(id) on delete cascade,
  platform   text not null check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- RLS
alter table invites       enable row level security;
alter table media_likes   enable row level security;
alter table comments      enable row level security;
alter table notifications enable row level security;
alter table push_tokens   enable row level security;

create policy invites_select on invites for select using (is_admin(family_id));
-- criar e revogar só pelas funções

-- curtir/comentar só fotos que a pessoa enxerga (a subconsulta em media já passa pela RLS de media)
create policy likes_select on media_likes for select using (is_member(family_id));
create policy likes_insert on media_likes for insert with check (
  user_id = auth.uid() and is_member(family_id)
  and exists (select 1 from media m where m.id = media_id and m.family_id = media_likes.family_id and m.status = 'ready'));
create policy likes_delete on media_likes for delete using (user_id = auth.uid());

create policy comments_select on comments for select using (is_member(family_id) and deleted_at is null);
create policy comments_insert on comments for insert with check (
  author_id = auth.uid() and deleted_at is null and can(family_id, 'comment')
  and exists (select 1 from media m where m.id = media_id and m.family_id = comments.family_id and m.status = 'ready'));
-- apagar: pela função delete_comment (autor ou administrador)

-- familiar vê só quem já está ativo; administradores veem também os pedidos
drop policy members_select on family_members;
create policy members_select on family_members for select using (
  user_id = auth.uid() or (is_member(family_id) and (status = 'active' or is_admin(family_id))));

create policy notifications_select on notifications for select using (user_id = auth.uid() and is_member(family_id));

create policy push_tokens_own on push_tokens for select using (user_id = auth.uid());
create policy push_tokens_delete on push_tokens for delete using (user_id = auth.uid());

-- perfis: quem pediu para entrar também aparece para os administradores (para poderem aprovar)
drop policy profiles_select on profiles;
create policy profiles_select on profiles for select using (
  id = auth.uid() or exists (
    select 1 from family_members a join family_members b on a.family_id = b.family_id
     where a.user_id = auth.uid() and a.status = 'active' and b.user_id = profiles.id
       and (b.status = 'active' or a.role in ('admin', 'coadmin'))));

-- ---------------------------------------------------------------- avisos automáticos
create function notify(p_family uuid, p_user uuid, p_kind notification_kind, p_actor uuid,
                       p_media uuid default null, p_comment uuid default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_user is null or p_user = p_actor then return; end if;
  -- fotos novas e curtidas da mesma pessoa em 30 min viram um aviso só
  if p_kind in ('new_media', 'media_pending', 'like') then
    update notifications set count = count + 1, created_at = now(), read_at = null, pushed_at = null,
           media_id = coalesce(p_media, media_id)
     where id = (select id from notifications
                  where user_id = p_user and family_id = p_family and kind = p_kind and actor_id = p_actor
                    and read_at is null and created_at > now() - interval '30 minutes'
                    and (p_kind <> 'like' or media_id = p_media)
                  order by created_at desc limit 1);
    if found then return; end if;
  end if;
  insert into notifications (family_id, user_id, kind, actor_id, media_id, comment_id)
  values (p_family, p_user, p_kind, p_actor, p_media, p_comment);
end $$;
revoke execute on function notify(uuid, uuid, notification_kind, uuid, uuid, uuid) from public, anon, authenticated;

-- foto ficou pronta (ou entrou na fila de aprovação)
create function media_status_changed() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if new.status = old.status or new.deleted_at is not null then return new; end if;
  if new.status = 'ready' then
    for r in select user_id from family_members where family_id = new.family_id and status = 'active' loop
      perform notify(new.family_id, r.user_id, 'new_media', new.uploader_id, new.id);
    end loop;
    if old.status = 'pending_approval' then
      perform notify(new.family_id, new.uploader_id, 'media_approved', auth.uid(), new.id);
    end if;
  elsif new.status = 'pending_approval' then
    for r in select user_id from family_members where family_id = new.family_id and status = 'active' and role in ('admin', 'coadmin') loop
      perform notify(new.family_id, r.user_id, 'media_pending', new.uploader_id, new.id);
    end loop;
  end if;
  return new;
end $$;
create trigger media_status_notify after update of status on media for each row execute function media_status_changed();

create function comment_added() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  -- quem enviou a foto e quem já comentou nela
  for r in select distinct u from (
      select uploader_id u from media where id = new.media_id
      union select author_id from comments where media_id = new.media_id and deleted_at is null) x
    where exists (select 1 from family_members where family_id = new.family_id and user_id = x.u and status = 'active') loop
    perform notify(new.family_id, r.u, 'comment', new.author_id, new.media_id, new.id);
  end loop;
  return new;
end $$;
create trigger comment_notify after insert on comments for each row execute function comment_added();

create function like_added() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform notify(new.family_id, (select uploader_id from media where id = new.media_id), 'like', new.user_id, new.media_id);
  return new;
end $$;
create trigger like_notify after insert on media_likes for each row execute function like_added();

-- ---------------------------------------------------------------- funções: convites
-- Cria um link de convite. Devolve o código uma única vez (o banco guarda só o hash).
create function create_invite(p_family uuid, p_label text default null, p_days int default 7, p_max_uses int default 10)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare tok text; iid uuid; exp timestamptz;
begin
  if not is_admin(p_family) then raise exception 'forbidden'; end if;
  tok := translate(encode(gen_random_bytes(18), 'base64'), '+/', '-_');
  insert into invites (family_id, token_hash, label, created_by, expires_at, max_uses)
  values (p_family, encode(digest(tok, 'sha256'), 'hex'), nullif(btrim(p_label), ''), auth.uid(),
          now() + make_interval(days => least(greatest(p_days, 1), 30)), p_max_uses)
  returning id, expires_at into iid, exp;
  return json_build_object('id', iid, 'token', tok, 'expires_at', exp);
end $$;

create function revoke_invite(p_invite uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update invites set revoked_at = now() where id = p_invite and revoked_at is null and is_admin(family_id);
  if not found then raise exception 'forbidden'; end if;
end $$;

-- O que a pessoa convidada vê antes de pedir para entrar: só o nome da família e de quem convidou.
create function invite_preview(p_token text) returns json
language plpgsql stable security definer set search_path = public, extensions as $$
declare i invites; fam text; who text;
begin
  select * into i from invites where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex');
  if i.id is null then return json_build_object('valid', false, 'reason', 'not_found'); end if;
  if i.revoked_at is not null then return json_build_object('valid', false, 'reason', 'revoked'); end if;
  if i.expires_at < now() then return json_build_object('valid', false, 'reason', 'expired'); end if;
  if i.uses >= i.max_uses then return json_build_object('valid', false, 'reason', 'used_up'); end if;
  select name into fam from families where id = i.family_id and deleted_at is null;
  if fam is null then return json_build_object('valid', false, 'reason', 'not_found'); end if;
  select split_part(name, ' ', 1) into who from profiles where id = i.created_by;
  return json_build_object('valid', true, 'family_name', fam, 'invited_by', coalesce(nullif(who, ''), 'Alguém da família'));
end $$;

-- Pede para entrar. A pessoa fica "aguardando" até um administrador aprovar.
create function accept_invite(p_token text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare i invites; cur family_members; admin_row record;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from consents where user_id = auth.uid()) then raise exception 'consent_required'; end if;
  select * into i from invites where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex') for update;
  if i.id is null or i.revoked_at is not null or i.expires_at < now() or i.uses >= i.max_uses then
    raise exception 'invite_invalid';
  end if;
  select * into cur from family_members where family_id = i.family_id and user_id = auth.uid();
  if cur.status = 'active' then return json_build_object('status', 'active', 'family_id', i.family_id); end if;
  if cur.status = 'pending' then return json_build_object('status', 'pending', 'family_id', i.family_id); end if;
  if cur.status = 'removed' then raise exception 'invite_invalid'; end if; -- removido só volta se o admin reativar
  insert into family_members (family_id, user_id, role, status, invite_id)
  values (i.family_id, auth.uid(), 'family', 'pending', i.id);
  update invites set uses = uses + 1 where id = i.id;
  for admin_row in select user_id from family_members where family_id = i.family_id and status = 'active' and role in ('admin', 'coadmin') loop
    perform notify(i.family_id, admin_row.user_id, 'join_request', auth.uid());
  end loop;
  return json_build_object('status', 'pending', 'family_id', i.family_id);
end $$;

-- Pedidos da própria pessoa que ainda esperam aprovação (ela ainda não enxerga a família pela RLS).
create function my_pending_requests() returns table (family_id uuid, family_name text, requested_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.family_id, f.name, m.requested_at from family_members m join families f on f.id = m.family_id
   where m.user_id = auth.uid() and m.status = 'pending' and f.deleted_at is null;
$$;

create function cancel_my_request(p_family uuid) returns void
language sql security definer set search_path = public as $$
  delete from family_members where family_id = p_family and user_id = auth.uid() and status = 'pending';
$$;

-- ---------------------------------------------------------------- funções: membros
-- Aprova, muda papel ou permissões de alguém. Regras:
--  · ninguém muda o administrador principal nem a si mesmo;
--  · coadministrador só mexe em familiares e não cria outro coadministrador;
--  · só o administrador cria ou altera coadministradores.
create function update_member(p_family uuid, p_user uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare me family_members; t family_members; new_role member_role;
begin
  select * into me from family_members where family_id = p_family and user_id = auth.uid() and status = 'active';
  if me.role is null or me.role = 'family' then raise exception 'forbidden'; end if;
  select * into t from family_members where family_id = p_family and user_id = p_user for update;
  if t.user_id is null or t.role = 'admin' or t.user_id = auth.uid() or t.status = 'removed' and not (p ? 'status') then
    raise exception 'forbidden';
  end if;
  new_role := coalesce((p->>'role')::member_role, t.role);
  if new_role = 'admin' then raise exception 'forbidden'; end if;
  if me.role = 'coadmin' and (t.role = 'coadmin' or new_role = 'coadmin') then raise exception 'forbidden'; end if;
  if p ? 'status' and p->>'status' not in ('active', 'removed') then raise exception 'forbidden'; end if;

  update family_members set
    role           = new_role,
    status         = coalesce((p->>'status')::member_status, status),
    approved_by    = case when status = 'pending' and p->>'status' = 'active' then auth.uid() else approved_by end,
    relation       = case when p ? 'relation' then nullif(btrim(p->>'relation'), '') else relation end,
    can_upload     = coalesce((p->>'can_upload')::boolean, can_upload),
    upload_needs_approval = coalesce((p->>'upload_needs_approval')::boolean, upload_needs_approval),
    can_download   = coalesce((p->>'can_download')::boolean, can_download),
    can_share      = coalesce((p->>'can_share')::boolean, can_share),
    can_screenshot = coalesce((p->>'can_screenshot')::boolean, can_screenshot),
    can_comment    = coalesce((p->>'can_comment')::boolean, can_comment),
    watermark      = coalesce((p->>'watermark')::boolean, watermark)
  where family_id = p_family and user_id = p_user;

  if t.status = 'pending' and p->>'status' = 'active' then
    perform notify(p_family, p_user, 'approved', auth.uid());
  end if;
  if p->>'status' = 'removed' then
    delete from notifications where family_id = p_family and user_id = p_user;
  end if;
end $$;

-- Recusar um pedido apaga o pedido (a pessoa pode ser convidada de novo depois).
create function reject_request(p_family uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin(p_family) then raise exception 'forbidden'; end if;
  delete from family_members where family_id = p_family and user_id = p_user and status = 'pending';
  if not found then raise exception 'not_found'; end if;
end $$;

create function set_my_notification_prefs(p_family uuid, p_media boolean, p_comments boolean, p_likes boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  update family_members set notify_media = p_media, notify_comments = p_comments, notify_likes = p_likes
   where family_id = p_family and user_id = auth.uid() and status = 'active';
  if not found then raise exception 'forbidden'; end if;
end $$;

-- ---------------------------------------------------------------- funções: fotos e comentários
create function review_media(p_media uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare f uuid;
begin
  select family_id into f from media where id = p_media and status = 'pending_approval' and deleted_at is null;
  if f is null or not is_admin(f) then raise exception 'forbidden'; end if;
  if p_approve then update media set status = 'ready' where id = p_media;
  else update media set deleted_at = now() where id = p_media; end if;
end $$;

create function delete_comment(p_comment uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update comments set deleted_at = now()
   where id = p_comment and deleted_at is null
     and is_member(family_id) and (author_id = auth.uid() or is_admin(family_id));
  if not found then raise exception 'forbidden'; end if;
end $$;

create function mark_notifications_read(p_family uuid) returns void
language sql security definer set search_path = public as $$
  update notifications set read_at = now() where family_id = p_family and user_id = auth.uid() and read_at is null;
$$;

-- ---------------------------------------------------------------- funções: notificações no celular
-- O aparelho se registra para receber avisos. Se o mesmo aparelho já era de outra conta, passa a ser desta.
create function register_push_token(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_token !~ '^(Expo|Exponent)PushToken\[[A-Za-z0-9_-]+\]$' then raise exception 'invalid_token'; end if;
  insert into push_tokens (token, user_id, platform) values (p_token, auth.uid(), p_platform)
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end $$;

-- Usada só pelo servidor: avisos ainda não enviados ao celular, com o que precisa para montar o texto.
create function pending_pushes(p_limit int default 200) returns table (
  id uuid, user_id uuid, kind notification_kind, count int, family_name text, actor_name text,
  media_id uuid, child_names text, comment_body text, tokens text[], wanted boolean)
language sql stable security definer set search_path = public as $$
  select n.id, n.user_id, n.kind, n.count, f.name, coalesce(nullif(pa.name, ''), 'Alguém da família'),
         n.media_id,
         (select string_agg(c.name, ' e ' order by c.name) from media_children mc join children c on c.id = mc.child_id where mc.media_id = n.media_id),
         (select left(body, 120) from comments where id = n.comment_id),
         coalesce((select array_agg(t.token) from push_tokens t where t.user_id = n.user_id), '{}'),
         case n.kind when 'new_media' then m.notify_media when 'comment' then m.notify_comments
                     when 'like' then m.notify_likes else true end
    from notifications n
    join families f on f.id = n.family_id
    join family_members m on m.family_id = n.family_id and m.user_id = n.user_id and m.status = 'active'
    left join profiles pa on pa.id = n.actor_id
   where n.pushed_at is null and n.read_at is null and n.created_at > now() - interval '1 day'
   order by n.created_at limit p_limit;
$$;

create function mark_pushed(p_ids uuid[]) returns void
language sql security definer set search_path = public as $$
  update notifications set pushed_at = now() where id = any(p_ids);
$$;

create function forget_push_tokens(p_tokens text[]) returns void
language sql security definer set search_path = public as $$
  delete from push_tokens where token = any(p_tokens);
$$;

revoke execute on function pending_pushes(int), mark_pushed(uuid[]), forget_push_tokens(text[]) from public, anon, authenticated;

-- ---------------------------------------------------------------- permissões
grant select on invites, notifications, push_tokens to authenticated;
grant select, insert, delete on media_likes to authenticated;
grant select, insert on comments to authenticated;
grant delete on push_tokens to authenticated;
revoke all on invites, media_likes, comments, notifications, push_tokens from anon;
grant execute on function create_invite(uuid, text, int, int), revoke_invite(uuid), accept_invite(text),
  my_pending_requests(), cancel_my_request(uuid), update_member(uuid, uuid, jsonb), reject_request(uuid, uuid),
  set_my_notification_prefs(uuid, boolean, boolean, boolean), review_media(uuid, boolean), delete_comment(uuid),
  mark_notifications_read(uuid), register_push_token(text, text) to authenticated;
grant execute on function invite_preview(text) to anon, authenticated;
