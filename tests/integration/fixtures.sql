-- Disposable verification data. This file is intentionally not included in the default seed.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token
)
select admin.instance_id, fixture.id, admin.aud, admin.role, fixture.email, admin.encrypted_password, now(),
  admin.raw_app_meta_data, '{}', now(), now(), '', '', '', '', '', '', '', ''
from auth.users admin cross join (values
  ('20000000-0000-0000-0000-000000000001'::uuid, 'member@nexo.example'),
  ('20000000-0000-0000-0000-000000000002'::uuid, 'other@nexo.example')
) fixture(id, email) where admin.email = 'admin@nexo.example';

insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at)
select gen_random_uuid(), id, id::text, jsonb_build_object('sub', id, 'email', email, 'email_verified', true), 'email', now(), now()
from auth.users where email in ('member@nexo.example', 'other@nexo.example');

insert into public.companies(id, name, time_zone, cutoff) values
  ('20000000-0000-0000-0000-000000000010', 'Verificación de faltante', 'America/Bogota', date '2026-12-04'),
  ('20000000-0000-0000-0000-000000000011', 'Verificación simultánea', 'America/Bogota', date '2026-12-04');
insert into public.company_members(company_id, user_id, role) values
  ('10000000-0000-0000-0000-000000000010', '20000000-0000-0000-0000-000000000001', 'member'),
  ('20000000-0000-0000-0000-000000000010', '20000000-0000-0000-0000-000000000002', 'admin'),
  ('20000000-0000-0000-0000-000000000011', '10000000-0000-0000-0000-000000000001', 'admin');
insert into public.projects(id, company_id, name, kind) values
  ('20000000-0000-0000-0000-000000000020', '20000000-0000-0000-0000-000000000010', 'Faltante', 'project'),
  ('20000000-0000-0000-0000-000000000021', '20000000-0000-0000-0000-000000000011', 'Concurrencia', 'project');
insert into public.collaborators(id, company_id, name, country, currency, destination) values
  ('20000000-0000-0000-0000-000000000030', '20000000-0000-0000-0000-000000000010', 'Persona de prueba', 'CO', 'USDC', 'Demo ••44'),
  ('20000000-0000-0000-0000-000000000031', '20000000-0000-0000-0000-000000000011', 'Persona de prueba', 'CO', 'USDC', 'Demo ••55');
insert into public.funds(company_id, currency, balance) values
  ('20000000-0000-0000-0000-000000000010', 'USDC', 1000),
  ('20000000-0000-0000-0000-000000000011', 'USDC', 100);
insert into public.commitments(id, company_id, project_id, collaborator_id, concept, due_date, amount, currency) values
  ('20000000-0000-0000-0000-000000000040', '20000000-0000-0000-0000-000000000010', '20000000-0000-0000-0000-000000000020', '20000000-0000-0000-0000-000000000030', 'Débito excesivo', '2026-11-28', 650, 'USDC'),
  ('20000000-0000-0000-0000-000000000041', '20000000-0000-0000-0000-000000000010', '20000000-0000-0000-0000-000000000020', '20000000-0000-0000-0000-000000000030', 'Importe protegido', '2026-12-04', 400, 'USDC'),
  ('20000000-0000-0000-0000-000000000042', '20000000-0000-0000-0000-000000000011', '20000000-0000-0000-0000-000000000021', '20000000-0000-0000-0000-000000000031', 'Primera aprobación', '2026-12-05', 60, 'USDC'),
  ('20000000-0000-0000-0000-000000000043', '20000000-0000-0000-0000-000000000011', '20000000-0000-0000-0000-000000000021', '20000000-0000-0000-0000-000000000031', 'Segunda aprobación', '2026-12-05', 60, 'USDC');
