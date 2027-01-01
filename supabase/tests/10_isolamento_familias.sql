-- Prova que uma família nunca acessa dados de outra, nem por consulta, nem por escrita,
-- nem pelas funções do app. Rodar com: ./supabase/run-tests.sh
\set ON_ERROR_STOP on
\set QUIET on
set client_min_messages = notice;

-- ---------- preparação (como superusuário, no papel do servidor)
insert into auth.users (id, email) values
 ('aaaaaaaa-0000-0000-0000-000000000001', 'ana@a.test'),     -- admin família A
 ('aaaaaaaa-0000-0000-0000-000000000002', 'avo@a.test'),     -- familiar da A
 ('bbbbbbbb-0000-0000-0000-000000000001', 'bruno@b.test'),   -- admin família B
 ('cccccccc-0000-0000-0000-000000000001', 'sem@familia.test');-- sem família
insert into profiles (id, name) values
 ('aaaaaaaa-0000-0000-0000-000000000001', 'Ana'), ('aaaaaaaa-0000-0000-0000-000000000002', 'Vó Lúcia'),
 ('bbbbbbbb-0000-0000-0000-000000000001', 'Bruno'), ('cccccccc-0000-0000-0000-000000000001', 'Carla');

-- consentimento é obrigatório antes de criar família
select t.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select t.throws($$select create_family('Família A')$$, 'criar família sem consentimento é recusado');
insert into consents (user_id, version) values ('aaaaaaaa-0000-0000-0000-000000000001', '2027-01');
select t.throws($$insert into consents (user_id, version) values ('bbbbbbbb-0000-0000-0000-000000000001', 'x')$$,
  'ninguém registra consentimento em nome de outra pessoa');
create temp table ids (k text primary key, v uuid);
grant all on ids to authenticated;
insert into ids select 'famA', create_family('Família A');
with x as (insert into children (family_id, name, birth_date) select v, 'Helena', '2026-05-29' from ids where k='famA' returning id)
  insert into ids select 'helena', id from x;
insert into ids select 'mA1', (begin_upload((select v from ids where k='famA'), repeat('a',64), '2026-12-12 10:00-03', 'exif', 'photo', 'image/jpeg',
  array[(select v from ids where k='helena')])->>'media_id')::uuid;
insert into ids select 'mA2', (begin_upload((select v from ids where k='famA'), repeat('c',64), '2026-12-13 10:00-03', 'exif', 'photo', 'image/jpeg',
  array[(select v from ids where k='helena')])->>'media_id')::uuid;
reset role;

select t.as_user('bbbbbbbb-0000-0000-0000-000000000001');
insert into consents (user_id, version) values ('bbbbbbbb-0000-0000-0000-000000000001', '2027-01');
insert into ids select 'famB', create_family('Família B');
with x as (insert into children (family_id, name, birth_date) select v, 'Theo', '2024-10-15' from ids where k='famB' returning id)
  insert into ids select 'theo', id from x;
insert into ids select 'mB1', (begin_upload((select v from ids where k='famB'), repeat('b',64), '2026-12-20 10:00-03', 'exif', 'photo', 'image/jpeg',
  array[(select v from ids where k='theo')])->>'media_id')::uuid;
reset role;

-- servidor conclui os envios (como service_role faria) e grava a conexão do Drive
select complete_upload((select v from ids where k='mA1'), 'driveA1o', 'driveA1d', 'driveA1t');
select complete_upload((select v from ids where k='mB1'), 'driveB1o', 'driveB1d', 'driveB1t');
insert into family_drive (family_id, folder_id, refresh_token_enc, connected_by)
  select v, 'pastaA', 'segredo-cifrado-A', 'aaaaaaaa-0000-0000-0000-000000000001' from ids where k='famA';
-- vó entra na família A como familiar pendente
insert into family_members (family_id, user_id) select v, 'aaaaaaaa-0000-0000-0000-000000000002' from ids where k='famA';

-- ---------- 1. Família B não enxerga nada da A
select t.as_user('bbbbbbbb-0000-0000-0000-000000000001');
select t.ok((select count(*) from families where id = (select v from ids where k='famA')) = 0, 'B não vê a família A');
select t.ok((select count(*) from families) = 1, 'B vê só a própria família');
select t.ok((select count(*) from family_members where family_id = (select v from ids where k='famA')) = 0, 'B não vê membros da A');
select t.ok((select count(*) from children where family_id = (select v from ids where k='famA')) = 0, 'B não vê filhos da A');
select t.ok((select count(*) from media where family_id = (select v from ids where k='famA')) = 0, 'B não vê fotos da A');
select t.ok((select count(*) from media where drive_id_original like 'driveA%') = 0, 'B não descobre IDs do Drive da A');
select t.ok((select count(*) from media_children where family_id = (select v from ids where k='famA')) = 0, 'B não vê ligações foto-filho da A');
select t.ok((select count(*) from profiles where id::text like 'aaaaaaaa%') = 0, 'B não vê perfis de quem é da A');
select t.ok(not is_member((select v from ids where k='famA')), 'is_member(A) é falso para B');
select t.ok(not family_drive_connected((select v from ids where k='famA')), 'B não descobre se a A conectou o Drive');
select t.ok((select count(*) from media) = 1, 'B vê só a própria foto');

-- ---------- 2. Família B não escreve nada na A
select t.throws($$insert into children (family_id, name, birth_date) select v, 'Intruso', '2026-01-01' from ids where k='famA'$$,
  'B não cria filho na A');
update children set name = 'Hackeado' where id = (select v from ids where k='helena');
update families set name = 'Hackeada' where id = (select v from ids where k='famA');
delete from children where id = (select v from ids where k='helena');
select t.throws($$insert into family_members (family_id, user_id, role, status) select v, 'bbbbbbbb-0000-0000-0000-000000000001', 'admin', 'active' from ids where k='famA'$$,
  'B não se coloca como administrador da A');
select t.throws($$insert into media (family_id, uploader_id, sha256, taken_at, taken_at_source) select v, auth.uid(), repeat('d',64), now(), 'exif' from ids where k='famA'$$,
  'B não insere foto direto na tabela da A');
select t.throws($$select begin_upload((select v from ids where k='famA'), repeat('e',64), now(), 'exif', 'photo', 'image/jpeg', array[(select v from ids where k='helena')])$$,
  'B não reserva envio na A');
select t.throws($$select begin_upload((select v from ids where k='famB'), repeat('f',64), now(), 'exif', 'photo', 'image/jpeg', array[(select v from ids where k='helena')])$$,
  'B não liga foto da própria família a filho da A');
select t.throws($$select set_taken_at((select v from ids where k='mA1'), now())$$, 'B não muda a data de foto da A');
select t.throws($$select set_media_children((select v from ids where k='mA1'), array[(select v from ids where k='theo')])$$, 'B não move foto da A para filho dele');
select t.throws($$select delete_media((select v from ids where k='mA1'))$$, 'B não apaga foto da A');
select t.throws($$select * from family_drive$$, 'B não lê tabela de conexão do Drive');
select t.throws($$select complete_upload((select v from ids where k='mB1'), 'x', 'y', 'z')$$, 'usuário comum não conclui envio (só o servidor)');
update media set drive_id_original = 'trocado' where id = (select v from ids where k='mB1');
reset role;
select t.ok((select drive_id_original from media where id = (select v from ids where k='mB1')) = 'driveB1o', 'nem na própria família dá para editar mídia direto');
select t.ok((select name from children where id = (select v from ids where k='helena')) = 'Helena', 'filho da A continua intacto');
select t.ok((select name from families where id = (select v from ids where k='famA')) = 'Família A', 'nome da família A continua intacto');

-- ---------- 3. Quem não tem família e visitante anônimo não veem nada
select t.as_user('cccccccc-0000-0000-0000-000000000001');
select t.ok((select count(*) from families) + (select count(*) from children) + (select count(*) from media)
  + (select count(*) from media_children) + (select count(*) from family_members) = 0, 'usuário sem família não vê nada');
reset role;
select set_config('request.jwt.claims', '', false);
set role anon;
select t.ok((select count(*) from families) + (select count(*) from children) + (select count(*) from media) = 0, 'visitante anônimo não vê nada');
select t.throws($$select create_family('x')$$, 'visitante anônimo não cria família');
reset role;

-- ---------- 4. Familiar pendente e familiar aprovado
select t.as_user('aaaaaaaa-0000-0000-0000-000000000002');
select t.ok((select count(*) from media) = 0, 'familiar pendente ainda não vê fotos');
reset role;
update family_members set status = 'active' where user_id = 'aaaaaaaa-0000-0000-0000-000000000002';
select t.as_user('aaaaaaaa-0000-0000-0000-000000000002');
select t.ok((select count(*) from media) = 1, 'familiar aprovado vê só fotos prontas (não as em envio)');
select t.ok((select count(*) from media where family_id = (select v from ids where k='famB')) = 0, 'familiar da A continua sem ver a B');
select t.throws($$select begin_upload((select v from ids where k='famA'), repeat('9',64), now(), 'exif', 'photo', 'image/jpeg', array[(select v from ids where k='helena')])$$,
  'novo familiar, por padrão, não envia fotos');
select t.ok(not can((select v from ids where k='famA'), 'download') and not can((select v from ids where k='famA'), 'screenshot'),
  'novo familiar, por padrão, não baixa nem tira print');
select t.throws($$update family_members set role = 'admin', can_download = true where user_id = auth.uid()$$, 'familiar não consegue editar a tabela de membros direto');
reset role;
select t.ok((select role = 'family' and not can_download from family_members where user_id = 'aaaaaaaa-0000-0000-0000-000000000002'),
  'familiar não se promove nem se dá permissão');

-- ---------- 5. Duplicados, retomada e correção de data
select t.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select t.ok((begin_upload((select v from ids where k='famA'), repeat('a',64), now(), 'exif', 'photo', 'image/jpeg', array[(select v from ids where k='helena')])->>'duplicate')::boolean,
  'mesma foto enviada de novo é marcada como duplicada');
select t.ok((begin_upload((select v from ids where k='famA'), repeat('c',64), now(), 'exif', 'photo', 'image/jpeg', array[(select v from ids where k='helena')])->>'resumed')::boolean,
  'envio interrompido é retomado na mesma reserva');
select set_taken_at((select v from ids where k='mA1'), '2026-11-30 09:00-03');
select t.ok((select taken_at_source = 'manual' and taken_at = '2026-11-30 09:00-03' from media where id = (select v from ids where k='mA1')),
  'administrador corrige a data e a origem vira manual');
reset role;

-- ---------- 6. Garantia estrutural: toda tabela do app tem RLS
select t.ok(not exists (
  select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity), 'todas as tabelas do app têm RLS ligada');
select t.ok(not exists (
  select 1 from information_schema.columns col join pg_class c on c.relname = col.table_name
   join pg_namespace n on n.oid = c.relnamespace and n.nspname = col.table_schema
   where col.table_schema = 'public' and col.column_name = 'family_id'
     and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = col.table_name)
     and col.table_name <> 'family_drive'), 'toda tabela com family_id tem política de acesso');

\warn 'TODOS OS TESTES DE ISOLAMENTO PASSARAM'
