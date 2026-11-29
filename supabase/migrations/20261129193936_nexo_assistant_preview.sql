-- Both proposal creation and the assistant use the same exact terms calculation.
create function app_private.payment_terms_at_cutoff(p_company_id uuid, p_commitment_id uuid, p_protect_through date) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  c public.commitments;
  recipient public.collaborators;
  cutoff_date date;
  balance_now numeric;
  reserved numeric;
  available_after numeric;
  supported boolean;
  rate numeric;
  debit numeric;
  numerator numeric;
begin
  select * into strict c from public.commitments where company_id = p_company_id and id = p_commitment_id;
  select * into strict recipient from public.collaborators where company_id = p_company_id and id = c.collaborator_id;
  select cutoff into strict cutoff_date from public.companies where id = p_company_id;
  cutoff_date := greatest(cutoff_date, p_protect_through);
  select balance into balance_now from public.funds where company_id = p_company_id and currency = c.currency;
  reserved := app_private.reserve(p_company_id, c.currency, cutoff_date, c.id);

  if c.receive_currency is not null then
    if recipient.currency = c.receive_currency then
      rate := case recipient.country || ':' || recipient.currency
        when 'CO:COP' then 4000 when 'BR:BRL' then 5 when 'MX:MXN' then 20
        when 'CL:CLP' then 900 when 'AR:ARS' then 1000 end;
    end if;
    if rate is not null then
      numerator := c.receive_amount::numeric * 1000000;
      -- Round the source up to the nearest micro-USDC without numeric division rounding.
      debit := 1 + (div(numerator, rate) + case when mod(numerator, rate) > 0 then 1 else 0 end) * 0.000001;
    end if;
    available_after := balance_now - debit - reserved;
    return jsonb_build_object(
      'recipient', recipient.name, 'destination', recipient.destination, 'currency', 'USDC',
      'debit', trim_scale(debit)::text, 'receive', c.receive_amount, 'receive_currency', c.receive_currency,
      'fee', case when rate is not null then '1' end, 'fee_currency', 'USDC', 'rate', rate::text,
      'debit_cap', trim_scale(c.amount)::text,
      'block_reason', case when rate is null then 'route' when debit > c.amount then 'cap' end,
      'route', case when rate is not null then c.receive_currency || ' · Ruta simulada' end,
      'cutoff', cutoff_date, 'balance', trim_scale(balance_now)::text,
      'protected', trim_scale(reserved)::text, 'balance_after', trim_scale(balance_now - debit)::text,
      'free_after', trim_scale(available_after)::text,
      'shortfall', case when available_after is not null then trim_scale(greatest(-available_after, 0))::text end,
      'eligible', coalesce(debit <= c.amount and available_after >= 0 and c.state = 'pending', false)
    );
  end if;

  -- Preserve existing proposal snapshots and direct USDC behavior on upgrade.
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

create or replace function app_private.payment_terms(p_company_id uuid, p_commitment_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select app_private.payment_terms_at_cutoff(p_company_id, p_commitment_id, null)
$$;

create function app_private.assistant_preview(p_company_id uuid, p_commitment_id uuid, p_protect_through date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare terms jsonb;
begin
  perform app_private.require_member(p_company_id);
  if not exists (
    select 1 from public.commitments
    where company_id = p_company_id and id = p_commitment_id and state = 'pending'
  ) then return null; end if;
  terms := app_private.payment_terms_at_cutoff(p_company_id, p_commitment_id, p_protect_through);
  return (select jsonb_object_agg(key, value) from jsonb_each(terms)
    where key = any(array['currency','debit','receive','receive_currency','fee','fee_currency','rate',
      'debit_cap','block_reason','route','cutoff','protected','balance_after','free_after','shortfall','eligible']));
end $$;

create function public.nexo_assistant_preview(p_company_id uuid, p_commitment_id uuid, p_protect_through date)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select app_private.assistant_preview(p_company_id, p_commitment_id, p_protect_through)
$$;

revoke all on function app_private.payment_terms_at_cutoff(uuid, uuid, date) from public, anon, authenticated;
revoke all on function app_private.assistant_preview(uuid, uuid, date) from public, anon, authenticated;
revoke all on function public.nexo_assistant_preview(uuid, uuid, date) from public, anon, authenticated;
grant execute on function app_private.assistant_preview(uuid, uuid, date) to authenticated;
grant execute on function public.nexo_assistant_preview(uuid, uuid, date) to authenticated;
