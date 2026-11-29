-- Initial data for the browser workspace only. No provider credentials or payable destinations.
insert into auth.users (id) values ('40000000-0000-4000-8000-000000000001');
insert into public.companies (id, name, time_zone, cutoff, base_currency)
values ('40000000-0000-4000-8000-000000000010', 'Estudio Norte', 'America/Bogota',
  timezone('America/Bogota', now())::date + 5, 'USDC');
insert into public.company_members values
  ('40000000-0000-4000-8000-000000000010', '40000000-0000-4000-8000-000000000001', 'admin');
insert into public.funds(company_id,currency,balance) values ('40000000-0000-4000-8000-000000000010','USDC',0);

insert into public.projects (id,company_id,name,kind,period) values
  ('40000000-0000-4000-8000-000000000020','40000000-0000-4000-8000-000000000010','Sitio editorial','project',null),
  ('40000000-0000-4000-8000-000000000021','40000000-0000-4000-8000-000000000010','Equipo regional','payroll',
    to_char(timezone('America/Bogota', now()), 'YYYY-MM'));

with people (key, name, country, currency, suffix, project, concept, receives) as (values
  ('30','Alicia Mora','CO','COP','84','20','Identidad visual','400000'),
  ('31','Bruna Silva','BR','BRL','81','20','Diseño editorial','500'),
  ('32','Diego Reyes','MX','MXN','52','21','Nómina del mes','2000'),
  ('33','Camila Soto','CL','CLP','56','21','Nómina del mes','90000'),
  ('34','Lucía Torres','AR','ARS','54','21','Nómina del mes','100000')
), saved as (
  insert into public.collaborators (id,company_id,name,country,currency,destination)
  select ('40000000-0000-4000-8000-0000000000'||key)::uuid, '40000000-0000-4000-8000-000000000010',
    name,country,currency,'Demo ••'||suffix from people
  returning id,company_id,country
)
insert into public.commitments (id,company_id,project_id,collaborator_id,concept,due_date,amount,currency,receive_currency,receive_amount,simulation)
select ('40000000-0000-4000-8000-0000000000'||(key::integer+10)::text)::uuid, saved.company_id,
  ('40000000-0000-4000-8000-0000000000'||project)::uuid, saved.id, people.concept,
  timezone('America/Bogota', now())::date,101,'USDC',people.currency,receives,
  case when people.country='BR' then 'uncertain' else 'success' end
from people join saved using (country);

insert into app_private.demo_resolution_schedule values
  ('40000000-0000-4000-8000-000000000041', 'realized', interval '5 seconds');
