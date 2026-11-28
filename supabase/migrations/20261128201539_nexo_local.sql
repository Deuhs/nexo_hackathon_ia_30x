create schema app_private;
revoke all on schema app_private from public;
grant usage on schema app_private to authenticated;
alter default privileges in schema app_private revoke execute on functions from public;

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  time_zone text not null,
  cutoff date not null
);
create table public.company_members (
  company_id uuid not null references public.companies,
  user_id uuid not null references auth.users,
  role text not null check (role in ('admin', 'member')),
  primary key (company_id, user_id)
);
create index company_members_user on public.company_members (user_id, company_id);
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies,
  name text not null check (length(trim(name)) between 1 and 120),
  kind text not null check (kind in ('project', 'payroll')),
  period text check (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  check ((kind = 'payroll') = (period is not null)),
  unique (company_id, id)
);
create table public.collaborators (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies,
  name text not null check (length(trim(name)) between 1 and 120),
  country text not null check (country ~ '^[A-Z]{2}$'),
  currency text not null check (currency ~ '^[A-Z]{3,8}$'),
  destination text not null check (destination ~ '^Demo ••[A-Z0-9]{2,4}$'),
  unique (company_id, id)
);
create table public.funds (
  company_id uuid not null references public.companies,
  currency text not null check (currency ~ '^[A-Z]{3,8}$'),
  balance numeric(20,6) not null check (balance >= 0),
  primary key (company_id, currency)
);
create table public.commitments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies,
  project_id uuid not null,
  collaborator_id uuid not null,
  concept text not null check (length(trim(concept)) between 1 and 160),
  due_date date not null,
  amount numeric(20,6) not null check (amount > 0),
  currency text not null check (currency ~ '^[A-Z]{3,8}$'),
  state text not null default 'pending' check (state in ('pending', 'realized', 'reconciling')),
  simulation text not null default 'success' check (simulation in ('success', 'failure', 'uncertain')),
  foreign key (company_id, project_id) references public.projects (company_id, id),
  foreign key (company_id, collaborator_id) references public.collaborators (company_id, id),
  unique (company_id, id)
);
create index commitments_reserve on public.commitments (company_id, currency, due_date)
  where state in ('pending', 'reconciling');
create index commitments_project on public.commitments (company_id, project_id);
create table public.proposals (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies,
  commitment_id uuid not null,
  terms jsonb not null,
  state text not null check (state in ('ready', 'blocked', 'deferred', 'rejected', 'stale', 'confirmed')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  foreign key (company_id, commitment_id) references public.commitments (company_id, id),
  unique (company_id, id)
);
create index proposals_company on public.proposals (company_id, created_at);
create table public.operations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies,
  proposal_id uuid not null unique,
  commitment_id uuid not null,
  approved_by uuid not null references auth.users,
  approved_at timestamptz not null default now(),
  terms jsonb not null,
  state text not null check (state in ('realized', 'failed', 'reconciling')),
  reference text unique,
  foreign key (company_id, proposal_id) references public.proposals (company_id, id),
  foreign key (company_id, commitment_id) references public.commitments (company_id, id)
);
create unique index operations_active_commitment on public.operations (company_id, commitment_id)
  where state in ('realized', 'reconciling');

create function app_private.member_role(p_company_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select role from public.company_members where company_id = p_company_id and user_id = (select auth.uid())
$$;
revoke all on function app_private.member_role(uuid) from public, anon, authenticated;
grant execute on function app_private.member_role(uuid) to authenticated;

alter table public.companies enable row level security;
revoke all on table public.companies from public, anon, authenticated;
grant select on table public.companies to authenticated;
create policy companies_member on public.companies for select to authenticated
  using (app_private.member_role(id) is not null);

alter table public.company_members enable row level security;
revoke all on table public.company_members from public, anon, authenticated;
grant select on table public.company_members to authenticated;
create policy memberships_self on public.company_members for select to authenticated
  using (user_id = (select auth.uid()));

do $$
declare entity text;
begin
  foreach entity in array array['projects', 'collaborators', 'funds', 'commitments', 'proposals', 'operations'] loop
    execute format('alter table public.%I enable row level security', entity);
    execute format('revoke all on table public.%I from public, anon, authenticated', entity);
    execute format('grant select on table public.%I to authenticated', entity);
    execute format('create policy members_read on public.%I for select to authenticated using (app_private.member_role(company_id) is not null)', entity);
  end loop;
end $$;

create function app_private.require_member(p_company_id uuid, p_admin boolean default false) returns text
language plpgsql stable security definer set search_path = '' as $$
declare caller_role text := app_private.member_role(p_company_id);
begin
  if caller_role is null or (p_admin and caller_role <> 'admin') then
    raise exception 'Permiso insuficiente.' using errcode = '42501';
  end if;
  return caller_role;
end $$;

create function app_private.reserve(p_company_id uuid, p_currency text, p_cutoff date, p_except uuid default null)
returns numeric language sql stable set search_path = '' as $$
  select coalesce(sum(amount), 0)
    from public.commitments
    where company_id = p_company_id and currency = p_currency
      and (p_except is null or id <> p_except)
      and ((state = 'pending' and due_date <= p_cutoff) or state = 'reconciling')
$$;

create function app_private.payment_terms(p_company_id uuid, p_commitment_id uuid) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  c public.commitments;
  recipient public.collaborators;
  cutoff_date date;
  balance_now numeric;
  reserved numeric;
  available_after numeric;
  supported boolean;
begin
  select * into strict c from public.commitments where company_id = p_company_id and id = p_commitment_id;
  select * into strict recipient from public.collaborators where company_id = p_company_id and id = c.collaborator_id;
  select cutoff into strict cutoff_date from public.companies where id = p_company_id;
  select balance into balance_now from public.funds where company_id = p_company_id and currency = c.currency;
  reserved := app_private.reserve(p_company_id, c.currency, cutoff_date, c.id);
  available_after := balance_now - c.amount - reserved;
  supported := c.currency = 'USDC' and recipient.currency = c.currency;
  return jsonb_build_object(
    'recipient', recipient.name, 'destination', recipient.destination, 'currency', c.currency,
    'debit', trim_scale(c.amount)::text, 'receive', trim_scale(c.amount)::text, 'fee', '0',
    'route', case when supported then 'USDC · Demo' end, 'cutoff', cutoff_date,
    'balance', trim_scale(balance_now)::text, 'protected', trim_scale(reserved)::text,
    'balance_after', trim_scale(balance_now - c.amount)::text, 'free_after', trim_scale(available_after)::text,
    'shortfall', case when available_after is not null then trim_scale(greatest(-available_after, 0))::text end,
    'eligible', coalesce(available_after >= 0 and supported and c.state = 'pending', false)
  );
end $$;

create function public.nexo_prepare(p_company_id uuid, p_commitment_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare terms_snapshot jsonb; result public.proposals;
begin
  perform app_private.require_member(p_company_id);
  perform 1 from public.companies where id = p_company_id for update;
  if not exists(select 1 from public.commitments where id = p_commitment_id and company_id = p_company_id) then
    raise exception 'Compromiso no disponible.' using errcode = '22023';
  end if;
  terms_snapshot := app_private.payment_terms(p_company_id, p_commitment_id);
  insert into public.proposals (company_id, commitment_id, terms, state, expires_at)
    values (p_company_id, p_commitment_id, terms_snapshot,
      case when (terms_snapshot->>'eligible')::boolean then 'ready' else 'blocked' end,
      now() + interval '10 minutes') returning * into result;
  return to_jsonb(result);
end $$;

create function public.nexo_confirm(p_company_id uuid, p_proposal_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  proposal public.proposals;
  result public.operations;
  commitment public.commitments;
  current_terms jsonb;
  outcome text;
  simulated_id uuid := gen_random_uuid();
begin
  perform app_private.require_member(p_company_id, true);
  -- All writes affecting review or budget serialize on the same company row.
  perform 1 from public.companies where id = p_company_id for update;
  select * into proposal from public.proposals where company_id = p_company_id and id = p_proposal_id;
  if not found then raise exception 'Propuesta no disponible.' using errcode = '22023'; end if;

  select * into result from public.operations where company_id = p_company_id
    and (proposal_id = proposal.id or (commitment_id = proposal.commitment_id and state in ('realized', 'reconciling')))
    order by (proposal_id = proposal.id) desc limit 1;
  if found then return to_jsonb(result); end if;
  if proposal.state <> 'ready' then return jsonb_build_object('state', 'blocked'); end if;
  current_terms := app_private.payment_terms(p_company_id, proposal.commitment_id);
  if proposal.expires_at <= now() or current_terms is distinct from proposal.terms then
    update public.proposals set state = 'stale' where id = proposal.id;
    return jsonb_build_object('state', 'stale');
  end if;
  if not (current_terms->>'eligible')::boolean then return jsonb_build_object('state', 'blocked'); end if;

  select * into strict commitment from public.commitments where id = proposal.commitment_id and company_id = p_company_id;
  -- The simulator has no network client and cannot submit a payment.
  outcome := case commitment.simulation when 'success' then 'realized' when 'uncertain' then 'reconciling' else 'failed' end;
  insert into public.operations (id, company_id, proposal_id, commitment_id, approved_by, terms, state, reference)
    values (simulated_id, p_company_id, proposal.id, commitment.id, auth.uid(), proposal.terms, outcome,
      case when outcome = 'realized' then 'DEMO-' || simulated_id::text end)
    returning * into result;
  update public.proposals set state = 'confirmed' where id = proposal.id;
  if outcome = 'realized' then
    update public.funds set balance = balance - commitment.amount where company_id = p_company_id and currency = commitment.currency;
  end if;
  if outcome in ('realized', 'reconciling') then
    update public.commitments set state = outcome where id = commitment.id;
  end if;
  return to_jsonb(result);
end $$;

create function public.nexo_decide(p_company_id uuid, p_proposal_id uuid, p_decision text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.require_member(p_company_id, true);
  perform 1 from public.companies where id = p_company_id for update;
  if p_decision is null or p_decision not in ('deferred', 'rejected') then raise exception 'Decisión inválida.'; end if;
  update public.proposals set state = p_decision
    where id = p_proposal_id and company_id = p_company_id and state in ('ready', 'blocked');
  if not found then raise exception 'La propuesta ya no está pendiente.'; end if;
end $$;

create function public.nexo_set_cutoff(p_company_id uuid, p_cutoff date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.require_member(p_company_id, true);
  update public.companies set cutoff = p_cutoff where id = p_company_id;
end $$;

create function public.nexo_add_collaborator(p_company_id uuid, p_name text, p_country text, p_currency text, p_demo_suffix text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  perform app_private.require_member(p_company_id, true);
  perform 1 from public.companies where id = p_company_id for update;
  insert into public.collaborators(company_id, name, country, currency, destination)
    values (p_company_id, trim(p_name), upper(trim(p_country)), upper(trim(p_currency)), 'Demo ••' || upper(trim(p_demo_suffix)))
    returning id into new_id;
  return new_id;
end $$;

create function public.nexo_add_commitments(p_company_id uuid, p_project_id uuid, p_commitments jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare item jsonb; amount_text text;
begin
  perform app_private.require_member(p_company_id, true);
  perform 1 from public.companies where id = p_company_id for update;
  if p_commitments is null or jsonb_typeof(p_commitments) <> 'array' or jsonb_array_length(p_commitments) not between 1 and 50 then
    raise exception 'Agrega entre uno y cincuenta compromisos.';
  end if;
  foreach item in array (select array_agg(value) from jsonb_array_elements(p_commitments)) loop
    amount_text := item->>'amount';
    if amount_text is null or amount_text !~ '^[0-9]{1,14}(\.[0-9]{1,6})?$' then raise exception 'Importe inválido.'; end if;
    insert into public.commitments(company_id, project_id, collaborator_id, concept, due_date, amount, currency)
      values (p_company_id, p_project_id, (item->>'collaborator_id')::uuid,
        trim(item->>'concept'), (item->>'due_date')::date, amount_text::numeric, upper(item->>'currency'));
  end loop;
end $$;

create function public.nexo_add_project(p_company_id uuid, p_name text, p_kind text, p_period text, p_commitments jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  perform app_private.require_member(p_company_id, true);
  perform 1 from public.companies where id = p_company_id for update;
  insert into public.projects(company_id, name, kind, period) values (p_company_id, trim(p_name), p_kind, p_period)
    returning id into new_id;
  perform public.nexo_add_commitments(p_company_id, new_id, p_commitments);
  return new_id;
end $$;

create function public.nexo_overview(p_company_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  current_role text := app_private.require_member(p_company_id);
  company public.companies;
begin
  select * into strict company from public.companies where id = p_company_id;
  return jsonb_build_object('company', to_jsonb(company), 'role', current_role,
    'today', timezone(company.time_zone, now())::date,
    'funds', coalesce((select jsonb_agg(jsonb_build_object(
      'currency', f.currency, 'balance', trim_scale(f.balance)::text, 'reserved', trim_scale(x.reserved)::text,
      'free', trim_scale(f.balance - x.reserved)::text) order by f.currency)
      from public.funds f cross join lateral (select app_private.reserve(p_company_id, f.currency, company.cutoff) as reserved) x
      where f.company_id = p_company_id), '[]'::jsonb),
    'projects', coalesce((select jsonb_agg(to_jsonb(p) order by p.name, p.id) from public.projects p where p.company_id = p_company_id), '[]'::jsonb),
    'collaborators', coalesce((select jsonb_agg(to_jsonb(c) order by c.name, c.id) from public.collaborators c where c.company_id = p_company_id), '[]'::jsonb),
    'commitments', coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('amount', trim_scale(c.amount)::text) order by c.due_date, c.id)
      from public.commitments c where c.company_id = p_company_id), '[]'::jsonb),
    'proposals', coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at desc, p.id) from public.proposals p where p.company_id = p_company_id), '[]'::jsonb),
    'operations', coalesce((select jsonb_agg(to_jsonb(o) order by o.approved_at desc, o.id) from public.operations o where o.company_id = p_company_id), '[]'::jsonb)
  );
end $$;

do $$
declare signature text;
begin
  foreach signature in array array[
    'nexo_prepare(uuid,uuid)', 'nexo_confirm(uuid,uuid)', 'nexo_decide(uuid,uuid,text)', 'nexo_set_cutoff(uuid,date)',
    'nexo_add_collaborator(uuid,text,text,text,text)', 'nexo_add_commitments(uuid,uuid,jsonb)',
    'nexo_add_project(uuid,text,text,text,jsonb)', 'nexo_overview(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', signature);
    execute format('grant execute on function public.%s to authenticated', signature);
  end loop;
end $$;
