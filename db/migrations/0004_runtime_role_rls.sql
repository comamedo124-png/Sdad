-- Runtime role and strict RLS policies. Run as the Neon owner.
do $$
begin
  if not exists (select 1 from pg_roles where rolname='sdad_app') then
    create role sdad_app nologin nosuperuser nocreatedb nocreaterole noinherit nobypassrls;
  end if;
end $$;
alter role sdad_app nologin nosuperuser nocreatedb nocreaterole noinherit nobypassrls;

create or replace function app_has_tenant_role(target uuid, allowed text[])
returns boolean language sql stable security definer
set search_path=pg_catalog,public,pg_temp as $$
  select exists(select 1 from public.tenant_members m
    where m.tenant_id=target and m.user_id=public.app_current_user_id()
      and m.status='active' and m.role=any(allowed))
$$;

create or replace function app_user_in_tenant(target_user uuid, target_tenant uuid)
returns boolean language sql stable security definer
set search_path=pg_catalog,public,pg_temp as $$
  select exists(select 1 from public.tenant_members m
    where m.user_id=target_user and m.tenant_id=target_tenant and m.status='active')
$$;

create or replace function app_lookup_user(target_email text)
returns table(id uuid,email text,full_name text,password_hash text,status text)
language sql stable security definer
set search_path=pg_catalog,public,pg_temp as $$
  select u.id,u.email,u.full_name,u.password_hash,u.status
  from public.app_users u where u.email=lower(trim(target_email)) limit 1
$$;

drop policy if exists tenants_member_update on tenants;
create policy tenants_member_update on tenants for update
using (app_is_platform_admin() or (id=app_current_tenant_id() and app_has_tenant_role(id,array['owner','manager'])))
with check (app_is_platform_admin() or id=app_current_tenant_id());

drop policy if exists memberships_tenant_read on tenant_members;
drop policy if exists memberships_select_same_tenant on tenant_members;
drop policy if exists memberships_owner_manage on tenant_members;
drop policy if exists members_tenant_read on tenant_members;
drop policy if exists members_manager_write on tenant_members;
create policy members_tenant_read on tenant_members for select
using (app_is_platform_admin() or app_is_tenant_member(tenant_id));
create policy members_manager_write on tenant_members for all
using (app_is_platform_admin() or app_has_tenant_role(tenant_id,array['owner','manager']))
with check (app_is_platform_admin() or app_has_tenant_role(tenant_id,array['owner','manager']));

alter table app_users enable row level security;
alter table app_users force row level security;
drop policy if exists app_users_select_scoped on app_users;
create policy app_users_select_scoped on app_users for select
using (id=app_current_user_id() or app_is_platform_admin() or app_user_in_tenant(id,app_current_tenant_id()));
drop policy if exists app_users_insert_self on app_users;
create policy app_users_insert_self on app_users for insert
with check (id=app_current_user_id() or app_is_platform_admin());

revoke create on schema public from public;
grant usage on schema public to sdad_app;
grant connect on database sdad to sdad_app;
grant select,insert on app_users to sdad_app;
grant select,insert,update,delete on tenants,tenant_members,banks,clients,client_payments,expenses,cars,coverages,tenant_subscriptions,audit_logs to sdad_app;
grant select on subscription_plans to sdad_app;
grant select,insert,update,delete on auth_login_attempts to sdad_app;
grant usage,select on sequence audit_logs_id_seq to sdad_app;
grant execute on function app_current_user_id(),app_current_tenant_id(),app_is_platform_admin(),app_is_tenant_member(uuid),app_has_tenant_role(uuid,text[]),app_user_in_tenant(uuid,uuid),app_lookup_user(text) to sdad_app;
grant sdad_app to sdad_owner;

insert into schema_migrations(version,description)
values('0004_runtime_role_rls','Add a no-bypass runtime role and scoped user policies')
on conflict(version) do nothing;
