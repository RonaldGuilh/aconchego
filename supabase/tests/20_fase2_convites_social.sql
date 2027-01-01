-- Fase 2: convites, aprovação, permissões, curtidas, comentários e avisos.
-- Continua provando que uma família nunca alcança a outra.
\set ON_ERROR_STOP on
\set QUIET on
set client_min_messages = notice;

insert into auth.users (id, email) values
 ('dddddddd-0000-0000-0000-000000000001', 'dani@d.test'),   -- admin família D
 ('dddddddd-0000-0000-0000-000000000002', 'vo@d.test'),     -- avô convidado
 ('dddddddd-0000-0000-0000-000000000003', 'tia@d.test'),    -- tia convidada (vira coadmin)
 ('dddddddd-0000-0000-0000-000000000004', 'primo@d.test'),  -- primo convidado
 ('eeeeeeee-0000-0000-0000-000000000001', 'edu@e.test'),    -- admin família E
 ('ffffffff-0000-0000-0000-000000000001', 'estranho@x.test'); -- pegou um link que não é dele
insert into profiles (id, name) values
 ('dddddddd-0000-0000-0000-000000000001', 'Dani Lima'), ('dddddddd-0000-0000-0000-000000000002', 'Vô Zé'),
 ('dddddddd-0000-0000-0000-000000000003', 'Tia Bia'), ('dddddddd-0000-0000-0000-000000000004', 'Primo Léo'),
 ('eeeeeeee-0000-0000-0000-000000000001', 'Edu'), ('ffffffff-0000-0000-0000-000000000001', 'Estranho');
insert into consents (user_id, version) select id, '2027-01' from auth.users where id::text ~ '^(d|e|f)';

create temp table ids (k text primary key, v uuid, s text);
grant all on ids to authenticated, anon;

-- ---------- preparação: famílias D e E com uma foto pronta cada
select t.as_user('dddddddd-0000-0000-0000-000000000001');
insert into ids (k, v) select 'famD', create_family('Família D');
with x as (insert into children (family_id, name, birth_date) select v, 'Nina', '2026-08-01' from ids where k='famD' returning id)
  insert into ids (k, v) select 'nina', id from x;
insert into ids (k, v) select 'mD', (begin_upload((select v from ids where k='famD'), repeat('1',64), now(), 'exif', 'photo', 'image/jpeg',
  array[(select v from ids where k='nina')])->>'media_id')::uuid;
reset role;
select t.as_user('eeeeeeee-0000-0000-0000-000000000001');
insert into ids (k, v) select 'famE', create_family('Família E');
with x as (insert into children (family_id, name, birth_date) select v, 'Caio', '2025-03-01' from ids where k='famE' returning id)
  insert into ids (k, v) select 'caio', id from x;
insert into ids (k, v) select 'mE', (begin_upload((select v from ids where k='famE'), repeat('2',64), now(), 'exif', 'photo', 'image/jpeg',
  array[(select v from ids where k='caio')])->>'media_id')::uuid;
reset role;
select complete_upload((select v from ids where k='mD'), 'o', 'd', 't');
select complete_upload((select v from ids where k='mE'), 'o', 'd', 't');

-- ---------- 1. Convites
select t.as_user('dddddddd-0000-0000-0000-000000000001');
insert into ids (k, v, s) select 'invD', (j->>'id')::uuid, j->>'token'
  from (select create_invite((select v from ids where k='famD'), 'Avós e tios') j) x;
select t.ok(length((select s from ids where k='invD')) >= 24, 'convite gera um código longo e aleatório');
select t.ok((select count(*) from invites where token_hash = (select s from ids where k='invD')) = 0, 'o banco não guarda o código do convite, só o hash');
reset role;

select t.as_user('eeeeeeee-0000-0000-0000-000000000001');
select t.throws($$select create_invite((select v from ids where k='famD'))$$, 'E não cria convite para a família D');
select t.throws($$select revoke_invite((select v from ids where k='invD'))$$, 'E não revoga convite da D');
select t.ok((select count(*) from invites where family_id = (select v from ids where k='famD')) = 0, 'E não vê convites da D');
select t.throws($$insert into invites (family_id, token_hash, created_by) select v, 'x', auth.uid() from ids where k='famD'$$, 'E não insere convite direto na tabela');
reset role;

-- prévia do convite: só nome da família e primeiro nome de quem convidou; funciona antes de entrar
select set_config('request.jwt.claims', '', false);
set role anon;
select t.ok((select (invite_preview((select s from ids where k='invD'))->>'family_name') = 'Família D'), 'prévia do convite mostra o nome da família');
select t.ok((select (invite_preview((select s from ids where k='invD'))->>'invited_by') = 'Dani'), 'prévia mostra só o primeiro nome de quem convidou');
select t.ok(not (invite_preview('codigo-inventado')->>'valid')::boolean, 'código inventado não revela nada');
select t.throws($$select accept_invite((select s from ids where k='invD'))$$, 'visitante anônimo não entra com convite');
reset role;

-- vô e tia pedem para entrar
select t.as_user('dddddddd-0000-0000-0000-000000000002');
select t.ok(accept_invite((select s from ids where k='invD'))->>'status' = 'pending', 'quem usa o convite fica aguardando aprovação');
select t.ok(accept_invite((select s from ids where k='invD'))->>'status' = 'pending', 'usar o convite de novo não duplica o pedido');
select t.ok((select count(*) from media) + (select count(*) from children) + (select count(*) from families) = 0, 'pedido aguardando não vê fotos, filhos nem a família');
select t.ok((select family_name from my_pending_requests()) = 'Família D', 'quem aguarda vê o nome da família que pediu');
select t.throws($$select update_member((select v from ids where k='famD'), auth.uid(), '{"status":"active"}')$$, 'ninguém se aprova sozinho');
reset role;
select t.as_user('dddddddd-0000-0000-0000-000000000003');
select accept_invite((select s from ids where k='invD'));
reset role;
select t.ok((select uses from invites where id = (select v from ids where k='invD')) = 2, 'convite conta os usos');

-- ---------- 2. Aprovação e permissões
select t.as_user('dddddddd-0000-0000-0000-000000000001');
select t.ok((select count(*) from family_members where family_id = (select v from ids where k='famD') and status = 'pending') = 2, 'administrador vê os pedidos');
select t.ok((select count(*) from profiles where id = 'dddddddd-0000-0000-0000-000000000002') = 1, 'administrador vê o nome de quem pediu');
select t.ok((select count(*) from notifications where kind = 'join_request') = 2, 'administrador recebe aviso de cada pedido');
select update_member((select v from ids where k='famD'), 'dddddddd-0000-0000-0000-000000000002', '{"status":"active","relation":"Avô"}');
select update_member((select v from ids where k='famD'), 'dddddddd-0000-0000-0000-000000000003', '{"status":"active","role":"coadmin"}');
select t.throws($$select update_member((select v from ids where k='famD'), 'dddddddd-0000-0000-0000-000000000003', '{"role":"admin"}')$$, 'ninguém é promovido a administrador principal');
reset role;
select t.ok((select can_comment and not can_download and not can_upload and not can_screenshot and role = 'family'
  from family_members where user_id = 'dddddddd-0000-0000-0000-000000000002'), 'aprovado entra só com ver, curtir e comentar');

-- coadministradora aprova o primo, mas não mexe em coadministradores nem no administrador
select t.as_user('dddddddd-0000-0000-0000-000000000004');
select accept_invite((select s from ids where k='invD'));
reset role;
select t.as_user('dddddddd-0000-0000-0000-000000000003');
select update_member((select v from ids where k='famD'), 'dddddddd-0000-0000-0000-000000000004', '{"status":"active","can_upload":true}');
select t.throws($$select update_member((select v from ids where k='famD'), 'dddddddd-0000-0000-0000-000000000001', '{"can_download":false}')$$, 'coadministradora não mexe no administrador');
select t.throws($$select update_member((select v from ids where k='famD'), 'dddddddd-0000-0000-0000-000000000002', '{"role":"coadmin"}')$$, 'coadministradora não cria outro coadministrador');
select t.throws($$select update_member((select v from ids where k='famD'), auth.uid(), '{"can_download":true}')$$, 'ninguém muda as próprias permissões');
reset role;

-- familiar não muda ninguém
select t.as_user('dddddddd-0000-0000-0000-000000000002');
select t.throws($$select update_member((select v from ids where k='famD'), 'dddddddd-0000-0000-0000-000000000004', '{"can_download":true}')$$, 'familiar não muda permissões de ninguém');
select t.throws($$select create_invite((select v from ids where k='famD'))$$, 'familiar não cria convites');
select t.ok((select count(*) from invites) = 0, 'familiar não vê os convites');
reset role;

-- família E não mexe em ninguém da D
select t.as_user('eeeeeeee-0000-0000-0000-000000000001');
select t.throws($$select update_member((select v from ids where k='famD'), 'dddddddd-0000-0000-0000-000000000002', '{"can_download":true}')$$, 'E não muda permissões de membro da D');
select t.throws($$select reject_request((select v from ids where k='famD'), 'dddddddd-0000-0000-0000-000000000002')$$, 'E não remove ninguém da D');
reset role;

-- ---------- 3. Curtidas e comentários
select t.as_user('dddddddd-0000-0000-0000-000000000002');
insert into media_likes (media_id, user_id, family_id) select v, auth.uid(), (select v from ids where k='famD') from ids where k='mD';
with x as (insert into comments (media_id, family_id, author_id, body)
  select v, (select v from ids where k='famD'), auth.uid(), 'Que fofura!' from ids where k='mD' returning id)
  insert into ids (k, v) select 'cVo', id from x;
select t.throws($$insert into media_likes (media_id, user_id, family_id) select v, 'dddddddd-0000-0000-0000-000000000001', (select v from ids where k='famD') from ids where k='mD'$$,
  'ninguém curte em nome de outra pessoa');
select t.throws($$insert into media_likes (media_id, user_id, family_id) select v, auth.uid(), (select v from ids where k='famD') from ids where k='mE'$$,
  'não dá para curtir foto de outra família, nem disfarçando o family_id');
select t.throws($$insert into comments (media_id, family_id, author_id, body) select v, (select v from ids where k='famE'), auth.uid(), 'oi' from ids where k='mE'$$,
  'não dá para comentar em foto de outra família');
select t.throws($$insert into comments (media_id, family_id, author_id, body) select v, (select v from ids where k='famD'), auth.uid(), '   ' from ids where k='mD'$$,
  'comentário vazio é recusado');
update comments set body = 'editado por outro' where id = (select v from ids where k='cVo');
reset role;
select t.ok((select body from comments where id = (select v from ids where k='cVo')) = 'Que fofura!', 'comentário não é editado direto na tabela');

select t.as_user('eeeeeeee-0000-0000-0000-000000000001');
select t.ok((select count(*) from media_likes) + (select count(*) from comments where family_id = (select v from ids where k='famD')) = 0, 'E não vê curtidas nem comentários da D');
select t.throws($$select delete_comment((select v from ids where k='cVo'))$$, 'E não apaga comentário da D');
reset role;

select t.as_user('dddddddd-0000-0000-0000-000000000004');
select t.throws($$select delete_comment((select v from ids where k='cVo'))$$, 'familiar não apaga comentário de outra pessoa');
reset role;

-- administrador tira a permissão de comentar do primo
select t.as_user('dddddddd-0000-0000-0000-000000000001');
select update_member((select v from ids where k='famD'), 'dddddddd-0000-0000-0000-000000000004', '{"can_comment":false}');
reset role;
select t.as_user('dddddddd-0000-0000-0000-000000000004');
select t.throws($$insert into comments (media_id, family_id, author_id, body) select v, (select v from ids where k='famD'), auth.uid(), 'oi' from ids where k='mD'$$,
  'sem permissão de comentar, o comentário é recusado');
reset role;

-- ---------- 4. Avisos
select t.as_user('dddddddd-0000-0000-0000-000000000001');
select t.ok((select count(*) from notifications where kind = 'like') = 1 and (select count(*) from notifications where kind = 'comment') = 1,
  'quem enviou a foto é avisado da curtida e do comentário');
select mark_notifications_read((select v from ids where k='famD'));
select t.ok((select count(*) from notifications where read_at is null) = 0, 'marcar avisos como lidos');
reset role;
select t.as_user('dddddddd-0000-0000-0000-000000000002');
select t.ok((select count(*) from notifications where kind = 'approved') = 1, 'quem foi aprovado é avisado');
select t.ok((select count(*) from notifications where user_id <> auth.uid()) = 0, 'cada um vê só os próprios avisos');
reset role;
select t.as_user('eeeeeeee-0000-0000-0000-000000000001');
select t.ok((select count(*) from notifications where family_id = (select v from ids where k='famD')) = 0, 'E não vê avisos da D');
reset role;

-- novas fotos viram um aviso só por pessoa (12 fotos = "enviou 12 fotos")
select t.as_user('dddddddd-0000-0000-0000-000000000001');
do $$ declare i int; mid uuid; begin
  for i in 1..12 loop
    mid := (begin_upload((select v from ids where k='famD'), lpad(to_hex(1000 + i), 64, '0'), now(), 'exif', 'photo', 'image/jpeg',
            array[(select v from ids where k='nina')])->>'media_id')::uuid;
    insert into ids (k, v) values ('lote' || i, mid);
  end loop; end $$;
reset role;
select complete_upload(v, 'o', 'd', 't') from ids where k like 'lote%';
select t.ok((select count = 12 from notifications where user_id = 'dddddddd-0000-0000-0000-000000000002' and kind = 'new_media'),
  '12 fotos novas viram um único aviso "12 fotos"');

-- foto enviada pelo primo (precisa de aprovação) avisa só os administradores
select t.as_user('dddddddd-0000-0000-0000-000000000004');
insert into ids (k, v) select 'mPrimo', (begin_upload((select v from ids where k='famD'), repeat('7',64), now(), 'exif', 'photo', 'image/jpeg',
  array[(select v from ids where k='nina')])->>'media_id')::uuid;
reset role;
select complete_upload((select v from ids where k='mPrimo'), 'o', 'd', 't');
select t.ok((select status from media where id = (select v from ids where k='mPrimo')) = 'pending_approval', 'foto de familiar fica aguardando aprovação');
select t.ok((select count(*) from notifications where kind = 'media_pending' and user_id = 'dddddddd-0000-0000-0000-000000000002') = 0
  and (select count(*) from notifications where kind = 'media_pending' and user_id = 'dddddddd-0000-0000-0000-000000000003') = 1,
  'aviso de foto aguardando vai só para administradores');
select t.as_user('dddddddd-0000-0000-0000-000000000002');
select t.ok((select count(*) from media where id = (select v from ids where k='mPrimo')) = 0, 'outros familiares não veem a foto antes da aprovação');
select t.throws($$select review_media((select v from ids where k='mPrimo'), true)$$, 'familiar não aprova fotos');
reset role;
select t.as_user('eeeeeeee-0000-0000-0000-000000000001');
select t.throws($$select review_media((select v from ids where k='mPrimo'), true)$$, 'E não aprova fotos da D');
reset role;
select t.as_user('dddddddd-0000-0000-0000-000000000003');
select review_media((select v from ids where k='mPrimo'), true);
reset role;
select t.as_user('dddddddd-0000-0000-0000-000000000002');
select t.ok((select count(*) from media where id = (select v from ids where k='mPrimo')) = 1, 'depois de aprovada, a família toda vê');
reset role;
select t.ok((select count(*) from notifications where kind = 'media_approved' and user_id = 'dddddddd-0000-0000-0000-000000000004') = 1, 'quem enviou é avisado da aprovação');

-- ---------- 5. Notificações no celular
select t.as_user('dddddddd-0000-0000-0000-000000000002');
select register_push_token('ExponentPushToken[aparelhoDoVo]', 'android');
select t.throws($$select register_push_token('http://malicioso', 'android')$$, 'só aceita código de notificação válido');
select set_my_notification_prefs((select v from ids where k='famD'), false, true, true);
select t.throws($$select pending_pushes()$$, 'usuário comum não lê a fila de notificações');
select t.throws($$select mark_pushed(array[gen_random_uuid()])$$, 'usuário comum não mexe na fila');
reset role;
select t.as_user('eeeeeeee-0000-0000-0000-000000000001');
select t.ok((select count(*) from push_tokens) = 0, 'ninguém vê o aparelho de outra pessoa');
-- mesmo aparelho, outra conta: o aparelho passa para quem entrou por último
select register_push_token('ExponentPushToken[aparelhoDoVo]', 'android');
reset role;
select t.ok((select user_id from push_tokens where token = 'ExponentPushToken[aparelhoDoVo]') = 'eeeeeeee-0000-0000-0000-000000000001',
  'aparelho que trocou de conta só recebe avisos da conta atual');
select t.as_user('dddddddd-0000-0000-0000-000000000002');
select register_push_token('ExponentPushToken[aparelhoDoVo]', 'android');
reset role;
-- o servidor (service_role) lê a fila e respeita as preferências
select t.ok((select bool_and(not wanted) from pending_pushes() where user_id = 'dddddddd-0000-0000-0000-000000000002' and kind = 'new_media'),
  'quem desligou o aviso de fotos novas não recebe notificação delas');
select t.ok((select tokens = array['ExponentPushToken[aparelhoDoVo]'] from pending_pushes() where user_id = 'dddddddd-0000-0000-0000-000000000002' limit 1),
  'a fila traz os aparelhos de quem recebe');
select t.ok(not exists (select 1 from pending_pushes() p where p.user_id = 'dddddddd-0000-0000-0000-000000000002' and 'ExponentPushToken[aparelhoDoE]' = any(p.tokens)),
  'a fila nunca mistura aparelhos de outra família');

-- ---------- 6. Remover alguém
select t.as_user('dddddddd-0000-0000-0000-000000000001');
select update_member((select v from ids where k='famD'), 'dddddddd-0000-0000-0000-000000000004', '{"status":"removed"}');
reset role;
select t.as_user('dddddddd-0000-0000-0000-000000000004');
select t.ok((select count(*) from media) + (select count(*) from comments) + (select count(*) from children) + (select count(*) from notifications) = 0,
  'pessoa removida perde acesso a tudo na hora');
select t.throws($$select accept_invite((select s from ids where k='invD'))$$, 'pessoa removida não volta sozinha com o convite antigo');
reset role;

-- convite revogado e vencido deixam de funcionar
select t.as_user('dddddddd-0000-0000-0000-000000000001');
select revoke_invite((select v from ids where k='invD'));
reset role;
select t.as_user('ffffffff-0000-0000-0000-000000000001');
select t.throws($$select accept_invite((select s from ids where k='invD'))$$, 'convite revogado não funciona');
select t.ok(invite_preview((select s from ids where k='invD'))->>'reason' = 'revoked', 'prévia avisa que o convite foi cancelado');
reset role;
update invites set revoked_at = null, expires_at = now() - interval '1 minute' where id = (select v from ids where k='invD');
select t.as_user('ffffffff-0000-0000-0000-000000000001');
select t.throws($$select accept_invite((select s from ids where k='invD'))$$, 'convite vencido não funciona');
reset role;

-- ---------- 7. Garantias estruturais de novo, agora com as tabelas novas
select t.ok(not exists (
  select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity), 'todas as tabelas, inclusive as novas, têm RLS ligada');
select t.ok(not exists (
  select 1 from information_schema.columns col
   where col.table_schema = 'public' and col.column_name = 'family_id'
     and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = col.table_name)
     and col.table_name <> 'family_drive'), 'toda tabela com family_id tem política de acesso');
select t.ok(not has_function_privilege('authenticated', 'notify(uuid, uuid, notification_kind, uuid, uuid, uuid)', 'execute'),
  'ninguém cria avisos falsos para outra pessoa');

\warn 'TESTES DA FASE 2 PASSARAM'
