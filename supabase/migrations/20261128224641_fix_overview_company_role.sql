create or replace function public.nexo_overview(p_company_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  caller_role text := app_private.require_member(p_company_id);
  company public.companies;
begin
  select * into strict company from public.companies where id = p_company_id;
  return jsonb_build_object('company', to_jsonb(company), 'role', caller_role,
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
