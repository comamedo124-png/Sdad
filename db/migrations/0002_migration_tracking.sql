create table if not exists schema_migrations (
  version text primary key,
  description text not null,
  applied_at timestamptz not null default now()
);
insert into schema_migrations(version,description)
values('0001_initial_neon','Initial Sdad multi-office PostgreSQL schema')
on conflict(version) do nothing;
