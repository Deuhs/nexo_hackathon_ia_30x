-- Existing commitment amount/currency remain the source-side budget and reservation.
alter table public.commitments
  add column receive_currency text,
  add column receive_amount text,
  add constraint local_payout_terms check (
    (receive_currency is null and receive_amount is null) or (
      currency = 'USDC' and receive_currency is not null and receive_amount is not null
      and receive_currency in ('COP','BRL','MXN','CLP','ARS')
      and receive_amount ~ '^[0-9]{1,14}(\.[0-9]{1,2})?$'
      and receive_amount ~ '[1-9]' and (receive_currency <> 'CLP' or receive_amount !~ '\.')
    )
  );

create or replace function public.nexo_add_commitments(p_company_id uuid, p_project_id uuid, p_commitments jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare item jsonb; amount_text text; local_currency text; local_amount text;
begin
  perform app_private.require_member(p_company_id, true);
  perform 1 from public.companies where id = p_company_id for update;
  if p_commitments is null or jsonb_typeof(p_commitments) <> 'array' or jsonb_array_length(p_commitments) not between 1 and 50 then
    raise exception 'Agrega entre uno y cincuenta compromisos.';
  end if;
  foreach item in array (select array_agg(value) from jsonb_array_elements(p_commitments)) loop
    amount_text := item->>'amount';
    local_currency := upper(item->>'receive_currency');
    local_amount := item->>'receive_amount';
    if amount_text is null or amount_text !~ '^[0-9]{1,14}(\.[0-9]{1,6})?$' then raise exception 'Importe inválido.'; end if;
    if (local_currency is not null or local_amount is not null) and (
      upper(item->>'currency') is distinct from 'USDC' or local_currency is null or local_amount is null
      or local_currency not in ('COP','BRL','MXN','CLP','ARS')
      or local_amount !~ '^[0-9]{1,14}(\.[0-9]{1,2})?$' or local_amount !~ '[1-9]'
      or (local_currency = 'CLP' and local_amount ~ '\.')
    ) then raise exception 'Importe o moneda de cobro local inválidos.' using errcode = '22023'; end if;
    insert into public.commitments(company_id, project_id, collaborator_id, concept, due_date, amount, currency, receive_currency, receive_amount)
      values (p_company_id, p_project_id, (item->>'collaborator_id')::uuid, trim(item->>'concept'), (item->>'due_date')::date,
        amount_text::numeric, upper(item->>'currency'), local_currency,
        case when local_amount is not null then trim_scale(local_amount::numeric)::text end);
  end loop;
end $$;

-- Fixed teaching rates, not executable quotes. No provider access from PostgreSQL.
create or replace function app_private.payment_terms(p_company_id uuid, p_commitment_id uuid) returns jsonb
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

create or replace function public.nexo_confirm(p_company_id uuid, p_proposal_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  proposal public.proposals;
  result public.operations;
  commitment public.commitments;
  current_terms jsonb;
  outcome text;
  debit numeric;
  simulated_id uuid := gen_random_uuid();
begin
  perform app_private.require_member(p_company_id, true);
  perform 1 from public.companies where id = p_company_id for update;
  select * into proposal from public.proposals where company_id = p_company_id and id = p_proposal_id;
  if not found then raise exception 'Propuesta no disponible.' using errcode = '22023'; end if;

  select * into result from public.operations where company_id = p_company_id
    and (proposal_id = proposal.id or (commitment_id = proposal.commitment_id and state in ('realized', 'reconciling')))
    order by (proposal_id = proposal.id) desc limit 1;
  if found then return to_jsonb(result); end if;
  if proposal.state <> 'ready' then return jsonb_build_object('state', 'blocked'); end if;
  current_terms := app_private.payment_terms(p_company_id, proposal.commitment_id);
  if proposal.expires_at <= clock_timestamp() or current_terms is distinct from proposal.terms then
    update public.proposals set state = 'stale' where id = proposal.id;
    return jsonb_build_object('state', 'stale');
  end if;
  if not (current_terms->>'eligible')::boolean then return jsonb_build_object('state', 'blocked'); end if;

  select * into strict commitment from public.commitments where id = proposal.commitment_id and company_id = p_company_id;
  debit := (current_terms->>'debit')::numeric;
  outcome := case commitment.simulation when 'success' then 'realized' when 'uncertain' then 'reconciling' else 'failed' end;
  insert into public.operations (id, company_id, proposal_id, commitment_id, approved_by, terms, state, reference)
    values (simulated_id, p_company_id, proposal.id, commitment.id, auth.uid(), proposal.terms, outcome,
      case when outcome = 'realized' then 'DEMO-' || simulated_id::text end)
    returning * into result;
  update public.proposals set state = 'confirmed' where id = proposal.id;
  if outcome = 'realized' then
    update public.funds set balance = balance - debit
      where company_id = p_company_id and currency = commitment.currency and balance >= debit;
    if not found then raise exception 'Saldo simulado no disponible.'; end if;
  end if;
  if outcome in ('realized', 'reconciling') then
    update public.commitments set state = outcome where id = commitment.id;
  end if;
  return to_jsonb(result);
end $$;
