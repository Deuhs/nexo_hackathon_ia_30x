-- Separate local testing data from the simulated payment ledger.
create table app_private.belo_test_destinations (
  company_id uuid not null,
  collaborator_id uuid not null,
  currency text not null check (currency in ('USDC', 'COLt')),
  network text not null check (network in ('BASE', 'ARBITRUM_ONE', 'BELOTAG')),
  masked text not null check (masked ~ '^••••[A-Za-z0-9_.-]{0,4}$'),
  nonce bytea not null check (octet_length(nonce) = 12),
  ciphertext bytea not null check (octet_length(ciphertext) between 20 and 58),
  primary key (company_id, collaborator_id),
  foreign key (company_id, collaborator_id) references public.collaborators (company_id, id) on delete cascade
);
alter table app_private.belo_test_destinations enable row level security;
revoke all on app_private.belo_test_destinations from public, anon, authenticated, service_role;

create function app_private.require_destination_admin(p_company_id uuid, p_actor_id uuid)
returns void language plpgsql stable set search_path = '' as $$
begin
  if not exists (
    select 1 from public.company_members
    where company_id = p_company_id and user_id = p_actor_id and role = 'admin'
  ) then
    raise exception using errcode = '42501', message = 'Permission denied';
  end if;
end;
$$;

create function public.nexo_store_test_destination(
  p_company_id uuid, p_collaborator_id uuid, p_actor_id uuid,
  p_currency text, p_network text, p_masked text, p_nonce text, p_ciphertext text
) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.require_destination_admin(p_company_id, p_actor_id);
  insert into app_private.belo_test_destinations (company_id, collaborator_id, currency, network, masked, nonce, ciphertext)
  select c.company_id, c.id, p_currency, p_network, p_masked, decode(p_nonce, 'base64'), decode(p_ciphertext, 'base64')
  from public.collaborators c
  where c.company_id = p_company_id and c.id = p_collaborator_id
    and c.country = 'CO' and c.currency = upper(p_currency)
  on conflict (company_id, collaborator_id) do update
    set currency = excluded.currency, network = excluded.network, masked = excluded.masked,
        nonce = excluded.nonce, ciphertext = excluded.ciphertext;
  return found;
end;
$$;
revoke all on function public.nexo_store_test_destination(uuid, uuid, uuid, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.nexo_store_test_destination(uuid, uuid, uuid, text, text, text, text, text)
  to service_role;

create function public.nexo_test_destination_summary(p_company_id uuid, p_collaborator_id uuid, p_actor_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app_private.require_destination_admin(p_company_id, p_actor_id);
  return (
    select jsonb_build_object('currency', d.currency, 'network', d.network, 'masked', d.masked)
    from app_private.belo_test_destinations d
    join public.collaborators c on (c.company_id, c.id) = (d.company_id, d.collaborator_id)
    where d.company_id = p_company_id and d.collaborator_id = p_collaborator_id
      and c.country = 'CO' and c.currency = upper(d.currency)
  );
end;
$$;
revoke all on function public.nexo_test_destination_summary(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.nexo_test_destination_summary(uuid, uuid, uuid) to service_role;
