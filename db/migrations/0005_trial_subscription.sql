drop policy if exists subscriptions_trial_create on tenant_subscriptions;
create policy subscriptions_trial_create on tenant_subscriptions for insert
with check (
  tenant_id=app_current_tenant_id()
  and app_is_tenant_member(tenant_id)
  and status='trial'
);
insert into schema_migrations(version,description)
values('0005_trial_subscription','Allow a new office to start on a trial plan')
on conflict(version) do nothing;
