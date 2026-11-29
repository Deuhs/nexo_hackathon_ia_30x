create table app_private.demo_deposits (
  company_id uuid not null references public.companies,
  id uuid not null,
  created_by uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp(),
  confirmed_by uuid references auth.users,
  confirmed_at timestamptz,
  primary key (company_id, id),
  check ((confirmed_at is null) = (confirmed_by is null))
);
alter table app_private.demo_deposits enable row level security;
revoke all on app_private.demo_deposits from public, anon, authenticated, service_role;

create function app_private.demo_deposit_view(p_item app_private.demo_deposits)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', p_item.id, 'currency', 'USDC', 'amount', '1000',
    'status', case when p_item.confirmed_at is null then 'pending' else 'confirmed' end,
    'created_at', p_item.created_at, 'confirmed_at', p_item.confirmed_at)
$$;

create function app_private.apply_demo_deposit(p_company_id uuid, p_deposit_id uuid, p_confirm boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare item app_private.demo_deposits;
begin
  perform app_private.require_member(p_company_id, true);
  if p_deposit_id is null or p_confirm is null then
    raise exception 'Recarga de prueba inválida.' using errcode = '22023';
  end if;
  perform 1 from public.companies where id = p_company_id for update;
  if not p_confirm then
    insert into app_private.demo_deposits(company_id, id, created_by)
      values (p_company_id, p_deposit_id, auth.uid()) on conflict (company_id, id) do nothing;
  end if;
  select * into item from app_private.demo_deposits where company_id = p_company_id and id = p_deposit_id;
  if not found then raise exception 'Recarga de prueba no disponible.' using errcode = '22023'; end if;
  if p_confirm and item.confirmed_at is null then
    insert into public.funds(company_id, currency, balance) values (p_company_id, 'USDC', 1000)
      on conflict (company_id, currency) do update set balance = funds.balance + excluded.balance;
    update app_private.demo_deposits set confirmed_at = clock_timestamp(), confirmed_by = auth.uid()
      where company_id = p_company_id and id = p_deposit_id returning * into item;
  end if;
  return app_private.demo_deposit_view(item);
end $$;

create function app_private.list_demo_deposits(p_company_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app_private.require_member(p_company_id);
  return coalesce((select jsonb_agg(app_private.demo_deposit_view(d) order by d.created_at desc, d.id)
    from (select * from app_private.demo_deposits where company_id = p_company_id order by created_at desc, id limit 50) d), '[]'::jsonb);
end $$;

create function public.nexo_demo_deposit(p_company_id uuid, p_deposit_id uuid, p_confirm boolean)
returns jsonb language sql security invoker set search_path = '' as $$
  select app_private.apply_demo_deposit(p_company_id, p_deposit_id, p_confirm)
$$;

create function public.nexo_demo_deposits(p_company_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select app_private.list_demo_deposits(p_company_id)
$$;

revoke all on function app_private.demo_deposit_view(app_private.demo_deposits) from public, anon, authenticated;
revoke all on function app_private.apply_demo_deposit(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function app_private.list_demo_deposits(uuid) from public, anon, authenticated;
revoke all on function public.nexo_demo_deposit(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.nexo_demo_deposits(uuid) from public, anon, authenticated;
grant execute on function app_private.apply_demo_deposit(uuid, uuid, boolean) to authenticated;
grant execute on function app_private.list_demo_deposits(uuid) to authenticated;
grant execute on function public.nexo_demo_deposit(uuid, uuid, boolean) to authenticated;
grant execute on function public.nexo_demo_deposits(uuid) to authenticated;
