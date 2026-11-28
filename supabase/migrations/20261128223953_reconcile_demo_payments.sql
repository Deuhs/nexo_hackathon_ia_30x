create table app_private.demo_resolution_schedule (
  commitment_id uuid primary key references public.commitments (id),
  outcome text not null check (outcome in ('realized', 'failed')),
  ready_after interval not null check (ready_after between interval '0' and interval '5 minutes')
);
alter table app_private.demo_resolution_schedule enable row level security;
revoke all on app_private.demo_resolution_schedule from public, anon, authenticated;

create function app_private.reconcile_demo_operation(p_company_id uuid, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  operation public.operations;
  schedule app_private.demo_resolution_schedule;
  debit numeric;
begin
  perform app_private.require_member(p_company_id, true);
  perform 1 from public.companies where id = p_company_id for update;
  select * into operation from public.operations where id = p_operation_id and company_id = p_company_id;
  if not found then raise exception 'Movimiento no disponible.' using errcode = '22023'; end if;
  if operation.state <> 'reconciling' then return to_jsonb(operation); end if;

  select * into schedule from app_private.demo_resolution_schedule where commitment_id = operation.commitment_id;
  if not found or clock_timestamp() < operation.approved_at + schedule.ready_after then
    return to_jsonb(operation);
  end if;

  if schedule.outcome = 'realized' then
    debit := (operation.terms->>'debit')::numeric;
    update public.funds set balance = balance - debit
      where company_id = p_company_id and currency = operation.terms->>'currency' and balance >= debit;
    if not found then
      raise exception 'No se pudo conciliar el saldo simulado. El importe sigue protegido.';
    end if;
  end if;

  update public.commitments set state = case schedule.outcome when 'realized' then 'realized' else 'pending' end
    where id = operation.commitment_id and company_id = p_company_id;
  update public.operations
    set state = schedule.outcome,
        reference = case schedule.outcome when 'realized' then 'DEMO-' || operation.id::text end
    where id = operation.id and company_id = p_company_id returning * into operation;
  return to_jsonb(operation);
end $$;
revoke all on function app_private.reconcile_demo_operation(uuid, uuid) from public, anon, authenticated;
grant execute on function app_private.reconcile_demo_operation(uuid, uuid) to authenticated;

create function public.nexo_reconcile(p_company_id uuid, p_operation_id uuid) returns jsonb
language sql security invoker set search_path = '' as $$
  select app_private.reconcile_demo_operation(p_company_id, p_operation_id);
$$;
revoke all on function public.nexo_reconcile(uuid, uuid) from public, anon, authenticated;
grant execute on function public.nexo_reconcile(uuid, uuid) to authenticated;
