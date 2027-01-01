-- Sdad PostgreSQL foundation (Neon)
-- Additive first migration. Apply to the dedicated, empty Sdad database only.
-- All tenant-owned records are scoped by tenant_id. API must set transaction-local
-- app.user_id and app.tenant_id before accessing tenant data.

begin;
create extension if not exists pgcrypto;

create table if not exists app_users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  full_name text not null,
  password_hash text not null,
  status text not null default 'active' check (status in ('active','suspended')),
  is_platform_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  logo_url text,
  currency text not null default 'SAR',
  timezone text not null default 'Asia/Riyadh',
  status text not null default 'active' check (status in ('active','suspended','pending')),
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists tenants_one_primary_idx on tenants(is_primary) where is_primary;

create table if not exists tenant_members (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  user_id uuid not null references app_users(id) on delete cascade,
  role text not null default 'staff' check (role in ('owner','manager','accountant','staff','viewer')),
  permissions jsonb not null default '{}'::jsonb,
  status text not null default 'active' check (status in ('active','invited','suspended')),
  created_at timestamptz not null default now(),
  unique (tenant_id,user_id),
  unique (id,tenant_id)
);
create index if not exists tenant_members_user_idx on tenant_members(user_id);
create index if not exists tenant_members_tenant_idx on tenant_members(tenant_id);

create table if not exists subscription_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  price numeric(14,2) not null default 0 check (price >= 0),
  currency text not null default 'SAR',
  billing_interval text not null default 'monthly' check (billing_interval in ('monthly','yearly')),
  max_users integer,
  features jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists tenant_subscriptions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  plan_id uuid references subscription_plans(id) on delete set null,
  status text not null default 'trial' check (status in ('trial','active','past_due','cancelled','expired')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists tenant_subscriptions_tenant_idx on tenant_subscriptions(tenant_id,created_at desc);

create table if not exists banks (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null,
  recorded_balance numeric(14,2) not null default 0,
  actual_balance numeric(14,2) not null default 0,
  created_at timestamptz not null default now(),
  unique(id,tenant_id)
);
create table if not exists clients (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null,
  phone text,
  national_id text,
  bank text,
  contract_amount numeric(14,2) not null default 0,
  paid_amount numeric(14,2) not null default 0,
  status text not null default 'معلق',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(id,tenant_id)
);
create index if not exists clients_tenant_name_idx on clients(tenant_id,name);
create table if not exists client_payments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  client_id uuid not null,
  amount numeric(14,2) not null check (amount > 0),
  bank_id uuid,
  payment_date date not null default current_date,
  note text,
  created_by uuid references app_users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key(client_id,tenant_id) references clients(id,tenant_id) on delete cascade,
  foreign key(bank_id,tenant_id) references banks(id,tenant_id) on delete set null (bank_id)
);
create index if not exists payments_tenant_date_idx on client_payments(tenant_id,payment_date desc);

create table if not exists expenses (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  category text not null default 'أخرى',
  amount numeric(14,2) not null check (amount > 0),
  description text not null default '',
  bank_id uuid,
  expense_date date not null default current_date,
  refunded boolean not null default false,
  created_by uuid references app_users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key(bank_id,tenant_id) references banks(id,tenant_id) on delete set null
);
create index if not exists expenses_tenant_date_idx on expenses(tenant_id,expense_date desc);

create table if not exists cars (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  client_id uuid,
  payment_amount numeric(14,2) not null default 0,
  diff1 numeric(14,2) not null default 0,
  diff2 numeric(14,2) not null default 0,
  net_loss numeric(14,2) not null default 0,
  created_at timestamptz not null default now(),
  foreign key(client_id,tenant_id) references clients(id,tenant_id) on delete set null (client_id)
);
create index if not exists cars_tenant_idx on cars(tenant_id);

create table if not exists coverages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  person text not null,
  client_id uuid,
  total numeric(14,2) not null check (total > 0),
  paid numeric(14,2) not null default 0 check (paid >= 0),
  note text not null default '',
  created_at timestamptz not null default now(),
  foreign key(client_id,tenant_id) references clients(id,tenant_id) on delete set null
);
create index if not exists coverages_tenant_idx on coverages(tenant_id);

create table if not exists audit_logs (
  id bigserial primary key,
  tenant_id uuid references tenants(id) on delete set null,
  actor_user_id uuid references app_users(id) on delete set null,
  action text not null,
  entity_type text,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  ip_address inet,
  created_at timestamptz not null default now()
);
create index if not exists audit_tenant_created_idx on audit_logs(tenant_id,created_at desc);

-- RLS: the trusted API sets these values inside each transaction after verifying
-- the signed session and tenant membership. No database credentials reach browsers.
create or replace function app_current_user_id() returns uuid
language sql stable as $$
  select nullif(current_setting('app.user_id', true),'')::uuid
$$;
create or replace function app_current_tenant_id() returns uuid
language sql stable as $$
  select nullif(current_setting('app.tenant_id', true),'')::uuid
$$;
create or replace function app_is_platform_admin() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists(select 1 from app_users u where u.id = app_current_user_id() and u.is_platform_admin and u.status='active')
$$;
create or replace function app_is_tenant_member(target uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists(select 1 from tenant_members m where m.tenant_id=target and m.user_id=app_current_user_id() and m.status='active')
$$;

alter table tenants enable row level security;
alter table tenants force row level security;
alter table tenant_members enable row level security;

alter table banks enable row level security;
alter table banks force row level security;
alter table clients enable row level security;
alter table clients force row level security;
alter table client_payments enable row level security;
alter table client_payments force row level security;
alter table expenses enable row level security;
alter table expenses force row level security;
alter table cars enable row level security;
alter table cars force row level security;
alter table coverages enable row level security;
alter table coverages force row level security;
alter table tenant_subscriptions enable row level security;
alter table tenant_subscriptions force row level security;
alter table audit_logs enable row level security;
alter table audit_logs force row level security;

drop policy if exists tenants_create on tenants;
create policy tenants_create on tenants for insert with check (app_current_user_id() is not null);
drop policy if exists tenants_member_read on tenants;
create policy tenants_member_read on tenants for select using (app_is_platform_admin() or id=app_current_tenant_id() or app_is_tenant_member(id));
drop policy if exists tenants_member_update on tenants;
create policy tenants_member_update on tenants for update using (app_is_platform_admin() or (id=app_current_tenant_id() and exists(select 1 from tenant_members m where m.tenant_id=id and m.user_id=app_current_user_id() and m.role in ('owner','manager') and m.status='active'))) with check (app_is_platform_admin() or id=app_current_tenant_id());

drop policy if exists members_tenant_read on tenant_members;
create policy members_tenant_read on tenant_members for select using (app_is_platform_admin() or app_is_tenant_member(tenant_id));
drop policy if exists members_manager_write on tenant_members;
create policy members_manager_write on tenant_members for all using (app_is_platform_admin() or exists(select 1 from tenant_members m where m.tenant_id=tenant_members.tenant_id and m.user_id=app_current_user_id() and m.role in ('owner','manager') and m.status='active')) with check (app_is_platform_admin() or exists(select 1 from tenant_members m where m.tenant_id=tenant_members.tenant_id and m.user_id=app_current_user_id() and m.role in ('owner','manager') and m.status='active'));

do $$
declare t text;
begin
  foreach t in array array['banks','clients','client_payments','expenses','cars','coverages'] loop
    execute format('drop policy if exists tenant_isolation on %I',t);
    execute format('create policy tenant_isolation on %I for all using (tenant_id=app_current_tenant_id() and app_is_tenant_member(tenant_id)) with check (tenant_id=app_current_tenant_id() and app_is_tenant_member(tenant_id))',t);
  end loop;
end $$;

drop policy if exists subscriptions_tenant_read on tenant_subscriptions;
create policy subscriptions_tenant_read on tenant_subscriptions for select using (app_is_platform_admin() or app_is_tenant_member(tenant_id));
drop policy if exists subscriptions_platform_write on tenant_subscriptions;
create policy subscriptions_platform_write on tenant_subscriptions for all using (app_is_platform_admin()) with check (app_is_platform_admin());

drop policy if exists audit_read on audit_logs;
create policy audit_read on audit_logs for select using (app_is_platform_admin() or (tenant_id=app_current_tenant_id() and app_is_tenant_member(tenant_id)));
drop policy if exists audit_insert on audit_logs;
create policy audit_insert on audit_logs for insert with check (actor_user_id=app_current_user_id() and (tenant_id is null or tenant_id=app_current_tenant_id()));

-- No anonymous/public grants. The application connects with its private Neon role.
revoke all on all tables in schema public from public;
revoke all on all sequences in schema public from public;
grant select, insert, update, delete on tenants, tenant_members, banks, clients, client_payments, expenses, cars, coverages, tenant_subscriptions, audit_logs to current_user;
grant select on subscription_plans to current_user;
grant usage, select on all sequences in schema public to current_user;
grant execute on function app_current_user_id(), app_current_tenant_id(), app_is_platform_admin(), app_is_tenant_member(uuid) to current_user;

insert into subscription_plans(code,name,price,currency,billing_interval,max_users,features)
values
 ('starter','البداية',0,'SAR','monthly',3,'{"modules":["clients","payments","expenses","banks"]}'),
 ('business','الأعمال',99,'SAR','monthly',15,'{"modules":["all"]}'),
 ('enterprise','المؤسسات',299,'SAR','monthly',null,'{"modules":["all"],"priority_support":true}')
on conflict(code) do nothing;

commit;
