-- Local demo identities and non-payable destinations. Never apply this seed remotely.
create extension if not exists pgcrypto with schema extensions;

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new, email_change_token_current, phone_change, phone_change_token, reauthentication_token
) values (
  '00000000-0000-0000-0000-000000000000', '10000000-0000-0000-0000-000000000001',
  'authenticated', 'authenticated', 'admin@nexo.example',
  extensions.crypt('Nexo-Demo-2026!', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '', '', '', '', ''
);

insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at) values (
  '10000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000001',
  '{"sub":"10000000-0000-0000-0000-000000000001","email":"admin@nexo.example","email_verified":true}',
  'email', now(), now()
);

insert into public.companies(id, name, time_zone, cutoff) values
  ('10000000-0000-0000-0000-000000000010', 'Estudio Norte', 'America/Bogota', timezone('America/Bogota', now())::date + 5);
insert into public.company_members(company_id, user_id, role) values
  ('10000000-0000-0000-0000-000000000010', '10000000-0000-0000-0000-000000000001', 'admin');
insert into public.projects(id, company_id, name, kind) values
  ('10000000-0000-0000-0000-000000000020', '10000000-0000-0000-0000-000000000010', 'Sitio editorial', 'project');
insert into public.collaborators(id, company_id, name, country, currency, destination) values
  ('10000000-0000-0000-0000-000000000030', '10000000-0000-0000-0000-000000000010', 'Alicia Mora', 'CO', 'USDC', 'Demo ••74'),
  ('10000000-0000-0000-0000-000000000031', '10000000-0000-0000-0000-000000000010', 'Mateo Ruiz', 'CO', 'USDC', 'Demo ••19');
insert into public.funds(company_id, currency, balance) values
  ('10000000-0000-0000-0000-000000000010', 'USDC', 1000);
insert into public.commitments(id, company_id, project_id, collaborator_id, concept, due_date, amount, currency) values
  ('10000000-0000-0000-0000-000000000040', '10000000-0000-0000-0000-000000000010', '10000000-0000-0000-0000-000000000020',
   '10000000-0000-0000-0000-000000000030', 'Anticipo', timezone('America/Bogota', now())::date, 300, 'USDC'),
  ('10000000-0000-0000-0000-000000000041', '10000000-0000-0000-0000-000000000010', '10000000-0000-0000-0000-000000000020',
   '10000000-0000-0000-0000-000000000031', 'Saldo final', timezone('America/Bogota', now())::date + 5, 400, 'USDC');

-- These fictional commitments fall after the normal demo cutoff.
insert into public.commitments(id, company_id, project_id, collaborator_id, concept, due_date, amount, currency, simulation) values
  ('10000000-0000-0000-0000-000000000042', '10000000-0000-0000-0000-000000000010', '10000000-0000-0000-0000-000000000020',
   '10000000-0000-0000-0000-000000000030', 'Demo de conciliación · realizado', timezone('America/Bogota', now())::date + 14, 25, 'USDC', 'uncertain'),
  ('10000000-0000-0000-0000-000000000043', '10000000-0000-0000-0000-000000000010', '10000000-0000-0000-0000-000000000020',
   '10000000-0000-0000-0000-000000000031', 'Demo de conciliación · fallido', timezone('America/Bogota', now())::date + 14, 25, 'USDC', 'uncertain');

insert into app_private.demo_resolution_schedule (commitment_id, outcome, ready_after) values
  ('10000000-0000-0000-0000-000000000042','realized', interval '5 seconds'),
  ('10000000-0000-0000-0000-000000000043','failed', interval '5 seconds');
