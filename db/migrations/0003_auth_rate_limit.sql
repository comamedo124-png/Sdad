create table if not exists auth_login_attempts (
  email text primary key,
  failed_count integer not null default 0,
  window_started_at timestamptz not null default now(),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
revoke all on auth_login_attempts from public;
insert into schema_migrations(version,description)
values('0002_migration_tracking','Track applied database migrations')
on conflict(version) do nothing;
insert into schema_migrations(version,description)
values('0003_auth_rate_limit','Add login throttling')
on conflict(version) do nothing;
