alter table app_private.demo_deposits
  add column amount numeric(20, 6) not null default 1000 check (amount > 0);

create or replace function app_private.demo_deposit_view(p_item app_private.demo_deposits)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', p_item.id, 'currency', 'USDC', 'amount', pg_catalog.trim_scale(p_item.amount)::text,
    'status', case when p_item.confirmed_at is null then 'pending' else 'confirmed' end,
    'created_at', p_item.created_at, 'confirmed_at', p_item.confirmed_at)
$$;

create function app_private.apply_usdc_deposit(p_company_id uuid, p_deposit_id uuid, p_amount text, p_confirm boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  item app_private.demo_deposits;
  amount_to_credit numeric(20, 6);
begin
  perform app_private.require_member(p_company_id, true);
  if p_deposit_id is null or p_confirm is null then
    raise exception 'Recarga de prueba inválida.' using errcode = '22023';
  end if;
  if p_amount is null or p_amount !~ '^[0-9]{1,14}([.][0-9]{1,6})?$' then
    raise exception 'Importe inválido.' using errcode = '22023';
  end if;
  amount_to_credit := p_amount::numeric;
  if amount_to_credit <= 0 then
    raise exception 'Importe inválido.' using errcode = '22023';
  end if;

  perform 1 from public.companies where id = p_company_id for update;
  if not p_confirm then
    insert into app_private.demo_deposits(company_id, id, amount, created_by)
      values (p_company_id, p_deposit_id, amount_to_credit, auth.uid())
      on conflict (company_id, id) do nothing;
  end if;
  select * into item from app_private.demo_deposits where company_id = p_company_id and id = p_deposit_id;
  if not found then raise exception 'Recarga de prueba no disponible.' using errcode = '22023'; end if;
  if item.amount <> amount_to_credit then
    raise exception 'El importe no coincide con la referencia de recarga.' using errcode = '22023';
  end if;
  if p_confirm and item.confirmed_at is null then
    insert into public.funds(company_id, currency, balance) values (p_company_id, 'USDC', item.amount)
      on conflict (company_id, currency) do update set balance = funds.balance + excluded.balance;
    update app_private.demo_deposits set confirmed_at = clock_timestamp(), confirmed_by = auth.uid()
      where company_id = p_company_id and id = p_deposit_id returning * into item;
  end if;
  return app_private.demo_deposit_view(item);
end $$;

create or replace function app_private.apply_demo_deposit(p_company_id uuid, p_deposit_id uuid, p_confirm boolean)
returns jsonb language sql security definer set search_path = '' as $$
  select app_private.apply_usdc_deposit(p_company_id, p_deposit_id, '1000', p_confirm)
$$;

create function public.nexo_record_usdc_deposit(p_company_id uuid, p_deposit_id uuid, p_amount text, p_confirm boolean)
returns jsonb language sql security invoker set search_path = '' as $$
  select app_private.apply_usdc_deposit(p_company_id, p_deposit_id, p_amount, p_confirm)
$$;

revoke all on function app_private.apply_usdc_deposit(uuid, uuid, text, boolean) from public, anon, authenticated;
revoke all on function public.nexo_record_usdc_deposit(uuid, uuid, text, boolean) from public, anon, authenticated;
grant execute on function app_private.apply_usdc_deposit(uuid, uuid, text, boolean) to authenticated;
grant execute on function public.nexo_record_usdc_deposit(uuid, uuid, text, boolean) to authenticated;
