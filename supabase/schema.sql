-- AstroLens observation journal schema.
-- Run this in the Supabase SQL editor (or `supabase db push`).

create table if not exists public.observations (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  object_id text not null,
  object_name text not null,
  object_type text not null,
  observed_at timestamptz not null,
  latitude double precision not null default 0,
  longitude double precision not null default 0,
  telescope_id text,
  telescope_name text,
  eyepiece_id text,
  eyepiece_name text,
  magnification integer,
  bortle_class smallint not null default 6 check (bortle_class between 1 and 9),
  cloud_cover real,
  humidity real,
  wind_speed_kmh real,
  seeing text not null default 'unknown',
  transparency text not null default 'unknown',
  located boolean not null default false,
  notes text not null default '',
  sketch_path text,
  sketch_data_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists observations_user_observed_at_idx
  on public.observations (user_id, observed_at desc);

alter table public.observations enable row level security;

drop policy if exists "Users read their own observations" on public.observations;
create policy "Users read their own observations"
  on public.observations for select
  using (auth.uid() = user_id);

drop policy if exists "Users insert their own observations" on public.observations;
create policy "Users insert their own observations"
  on public.observations for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users update their own observations" on public.observations;
create policy "Users update their own observations"
  on public.observations for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users delete their own observations" on public.observations;
create policy "Users delete their own observations"
  on public.observations for delete
  using (auth.uid() = user_id);

-- Private bucket for sketches, one folder per user.
insert into storage.buckets (id, name, public)
values ('sketches', 'sketches', false)
on conflict (id) do nothing;

drop policy if exists "Users read their own sketches" on storage.objects;
create policy "Users read their own sketches"
  on storage.objects for select
  using (
    bucket_id = 'sketches'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users upload their own sketches" on storage.objects;
create policy "Users upload their own sketches"
  on storage.objects for insert
  with check (
    bucket_id = 'sketches'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users update their own sketches" on storage.objects;
create policy "Users update their own sketches"
  on storage.objects for update
  using (
    bucket_id = 'sketches'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users delete their own sketches" on storage.objects;
create policy "Users delete their own sketches"
  on storage.objects for delete
  using (
    bucket_id = 'sketches'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
