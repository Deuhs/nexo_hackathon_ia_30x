alter table public.companies add column base_currency text
  check (base_currency ~ '^[A-Z][A-Z0-9]{2,7}$');

-- Only the local simulator is registered. No provider credentials or network calls.
create function app_private.demo_funding_snapshot(p_company_id uuid, p_cutoff date) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'source', 'simulator', 'deposits', 'disabled',
    'funds', coalesce(jsonb_agg(jsonb_build_object(
      'currency', f.currency, 'balance', trim_scale(f.balance)::text, 'reserved', trim_scale(x.reserved)::text,
      'free', trim_scale(f.balance - x.reserved)::text) order by f.currency), '[]'::jsonb))
  from public.funds f
  cross join lateral (select app_private.reserve(p_company_id, f.currency, p_cutoff) as reserved) x
  where f.company_id = p_company_id
$$;

create function app_private.set_base_currency(p_company_id uuid, p_currency text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.require_member(p_company_id, true);
  if p_currency is null or p_currency !~ '^[A-Z][A-Z0-9]{2,7}$' or not exists (
    select 1 from public.funds where company_id = p_company_id and currency = p_currency
  ) then
    raise exception 'La moneda no está disponible para esta empresa.' using errcode = '22023';
  end if;
  update public.companies set base_currency = p_currency where id = p_company_id;
end $$;

create function public.nexo_set_base_currency(p_company_id uuid, p_currency text) returns void
language sql security invoker set search_path = '' as $$
  select app_private.set_base_currency(p_company_id, p_currency)
$$;

revoke all on function app_private.demo_funding_snapshot(uuid, date) from public, anon, authenticated;
revoke all on function app_private.set_base_currency(uuid, text) from public, anon, authenticated;
revoke all on function public.nexo_set_base_currency(uuid, text) from public, anon, authenticated;
grant execute on function app_private.set_base_currency(uuid, text) to authenticated;
grant execute on function public.nexo_set_base_currency(uuid, text) to authenticated;

create or replace function public.nexo_overview(p_company_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  caller_role text := app_private.require_member(p_company_id);
  company public.companies;
  funding_snapshot jsonb;
begin
  select * into strict company from public.companies where id = p_company_id;
  funding_snapshot := app_private.demo_funding_snapshot(p_company_id, company.cutoff);
  return jsonb_build_object('company', to_jsonb(company), 'role', caller_role,
    'today', timezone(company.time_zone, now())::date,
    'funds', funding_snapshot->'funds',
    'funding', funding_snapshot - 'funds',
    'projects', coalesce((select jsonb_agg(to_jsonb(p) order by p.name, p.id) from public.projects p where p.company_id = p_company_id), '[]'::jsonb),
    'collaborators', coalesce((select jsonb_agg(to_jsonb(c) order by c.name, c.id) from public.collaborators c where c.company_id = p_company_id), '[]'::jsonb),
    'commitments', coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('amount', trim_scale(c.amount)::text) order by c.due_date, c.id)
      from public.commitments c where c.company_id = p_company_id), '[]'::jsonb),
    'proposals', coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at desc, p.id) from public.proposals p where p.company_id = p_company_id), '[]'::jsonb),
    'operations', coalesce((select jsonb_agg(to_jsonb(o) order by o.approved_at desc, o.id) from public.operations o where o.company_id = p_company_id), '[]'::jsonb)
  );
end $$;
