-- Supabase Multi-Tenant Schema for Dammam Office SaaS
create table if not exists tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  currency text not null default 'SAR',
  created_at timestamptz default now()
);

create table if not exists clients (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null,
  bank text,
  contract_amount numeric(14,2) not null default 0,
  paid_amount numeric(14,2) not null default 0,
  status text not null default 'معلق'
);

create table if not exists client_payments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  client_id uuid not null references clients(id) on delete cascade,
  amount numeric(14,2) not null,
  paid_at date not null default current_date,
  note text
);

create table if not exists expenses (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  category text not null,
  amount numeric(14,2) not null,
  description text,
  refunded boolean not null default false,
  expense_date date not null default current_date
);

create table if not exists coverages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  client_id uuid references clients(id) on delete set null,
  person_name text not null,
  total_amount numeric(14,2) not null default 0,
  paid_amount numeric(14,2) not null default 0,
  note text
);
