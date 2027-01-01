-- Sdad SaaS: tenant isolation and membership migration
-- Apply only after reviewing the current Supabase schema and taking a backup.
-- This migration is additive; it does not drop or rewrite business data.

begin;

create table if not exists public.tenant_memberships (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member'
    check (role in ('owner', 'admin', 'accountant', 'viewer')),
  created_at timestamptz not null default now(),
  unique (tenant_id, user_id)
);

create index if not exists tenant_memberships_user_idx
  on public.tenant_memberships(user_id);
create index if not exists tenant_memberships_tenant_idx
  on public.tenant_memberships(tenant_id);

-- Required as the target of tenant-safe composite references.
create unique index if not exists clients_id_tenant_uidx
  on public.clients(id, tenant_id);

-- The current UI already uses banks and cars; give these records tenant ownership.
create table if not exists public.banks (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  recorded_balance numeric(14,2) not null default 0,
  actual_balance numeric(14,2) not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists banks_tenant_idx on public.banks(tenant_id);

create table if not exists public.cars (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  payment_amount numeric(14,2) not null default 0,
  diff1 numeric(14,2) not null default 0,
  diff2 numeric(14,2) not null default 0,
  net_loss numeric(14,2) not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists cars_tenant_idx on public.cars(tenant_id);

-- Match fields already used by the browser forms.
alter table public.client_payments
  add column if not exists bank_id uuid references public.banks(id) on delete set null;
alter table public.expenses
  add column if not exists bank_id uuid references public.banks(id) on delete set null;

-- Membership check is evaluated with the caller's auth.uid().
create or replace function public.is_tenant_member(target_tenant uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.tenant_memberships m
    where m.tenant_id = target_tenant
      and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_tenant_role(target_tenant uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.tenant_memberships m
    where m.tenant_id = target_tenant
      and m.user_id = (select auth.uid())
      and m.role = any(allowed_roles)
  );
$$;

revoke all on function public.is_tenant_member(uuid) from public;
revoke all on function public.has_tenant_role(uuid, text[]) from public;
grant execute on function public.is_tenant_member(uuid) to authenticated;
grant execute on function public.has_tenant_role(uuid, text[]) to authenticated;

-- First authenticated user creates an isolated office and becomes its owner.
create or replace function public.create_tenant(tenant_name text, tenant_currency text default 'SAR')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_tenant_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if nullif(trim(tenant_name), '') is null then
    raise exception 'Office name is required';
  end if;
  insert into public.tenants(name, currency)
    values (trim(tenant_name), coalesce(nullif(trim(tenant_currency), ''), 'SAR'))
    returning id into new_tenant_id;
  insert into public.tenant_memberships(tenant_id, user_id, role)
    values (new_tenant_id, auth.uid(), 'owner');
  return new_tenant_id;
end;
$$;
revoke all on function public.create_tenant(text, text) from public;
grant execute on function public.create_tenant(text, text) to authenticated;

alter table public.tenants enable row level security;
alter table public.tenant_memberships enable row level security;
alter table public.clients enable row level security;
alter table public.client_payments enable row level security;
alter table public.expenses enable row level security;
alter table public.coverages enable row level security;
alter table public.banks enable row level security;
alter table public.cars enable row level security;

drop policy if exists tenants_select_member on public.tenants;
create policy tenants_select_member on public.tenants
  for select to authenticated
  using (public.is_tenant_member(id));

drop policy if exists memberships_select_same_tenant on public.tenant_memberships;
create policy memberships_select_same_tenant on public.tenant_memberships
  for select to authenticated
  using (public.is_tenant_member(tenant_id));

drop policy if exists memberships_owner_manage on public.tenant_memberships;
create policy memberships_owner_manage on public.tenant_memberships
  for all to authenticated
  using (public.has_tenant_role(tenant_id, array['owner','admin']))
  with check (public.has_tenant_role(tenant_id, array['owner','admin']));

drop policy if exists clients_tenant_access on public.clients;
create policy clients_tenant_access on public.clients
  for all to authenticated
  using (public.is_tenant_member(tenant_id))
  with check (public.is_tenant_member(tenant_id));

drop policy if exists payments_tenant_access on public.client_payments;
create policy payments_tenant_access on public.client_payments
  for all to authenticated
  using (
    public.is_tenant_member(tenant_id)
    and exists (select 1 from public.clients c
      where c.id = client_id and c.tenant_id = client_payments.tenant_id)
    and (bank_id is null or exists (select 1 from public.banks b
      where b.id = client_payments.bank_id and b.tenant_id = client_payments.tenant_id))
  )
  with check (
    public.is_tenant_member(tenant_id)
    and exists (select 1 from public.clients c
      where c.id = client_id and c.tenant_id = client_payments.tenant_id)
    and (bank_id is null or exists (select 1 from public.banks b
      where b.id = client_payments.bank_id and b.tenant_id = client_payments.tenant_id))
  );

drop policy if exists expenses_tenant_access on public.expenses;
create policy expenses_tenant_access on public.expenses
  for all to authenticated
  using (
    public.is_tenant_member(tenant_id)
    and (bank_id is null or exists (select 1 from public.banks b
      where b.id = expenses.bank_id and b.tenant_id = expenses.tenant_id))
  )
  with check (
    public.is_tenant_member(tenant_id)
    and (bank_id is null or exists (select 1 from public.banks b
      where b.id = expenses.bank_id and b.tenant_id = expenses.tenant_id))
  );

drop policy if exists coverages_tenant_access on public.coverages;
create policy coverages_tenant_access on public.coverages
  for all to authenticated
  using (
    public.is_tenant_member(tenant_id)
    and (client_id is null or exists (select 1 from public.clients c
      where c.id = client_id and c.tenant_id = coverages.tenant_id))
  )
  with check (
    public.is_tenant_member(tenant_id)
    and (client_id is null or exists (select 1 from public.clients c
      where c.id = client_id and c.tenant_id = coverages.tenant_id))
  );

drop policy if exists banks_tenant_access on public.banks;
create policy banks_tenant_access on public.banks
  for all to authenticated
  using (public.is_tenant_member(tenant_id))
  with check (public.is_tenant_member(tenant_id));

drop policy if exists cars_tenant_access on public.cars;
create policy cars_tenant_access on public.cars
  for all to authenticated
  using (
    public.is_tenant_member(tenant_id)
    and (client_id is null or exists (select 1 from public.clients c
      where c.id = client_id and c.tenant_id = cars.tenant_id))
  )
  with check (
    public.is_tenant_member(tenant_id)
    and (client_id is null or exists (select 1 from public.clients c
      where c.id = client_id and c.tenant_id = cars.tenant_id))
  );

-- Explicit grants for the browser's authenticated Supabase role.
grant select on public.tenants, public.tenant_memberships to authenticated;
grant select, insert, update, delete on
  public.clients, public.client_payments, public.expenses,
  public.coverages, public.banks, public.cars
  to authenticated;

commit;
