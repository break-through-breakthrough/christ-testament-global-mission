-- 005_custom_slugs_recovery_and_oauth.sql
-- Adds editable custom share slugs with redirect history, password reset tokens,
-- session versioning for revocation, and connected social OAuth accounts.

alter table public.media_gallery add column if not exists custom_slug text;
alter table public.media_albums add column if not exists custom_slug text;
alter table public.sermons add column if not exists custom_slug text;
alter table public.sermons add column if not exists visibility text not null default 'published';

create unique index if not exists idx_media_gallery_custom_slug
  on public.media_gallery (lower(custom_slug))
  where custom_slug is not null and btrim(custom_slug) <> '';

create unique index if not exists idx_media_albums_custom_slug
  on public.media_albums (lower(custom_slug))
  where custom_slug is not null and btrim(custom_slug) <> '';

create unique index if not exists idx_sermons_custom_slug
  on public.sermons (lower(custom_slug))
  where custom_slug is not null and btrim(custom_slug) <> '';

create table if not exists public.media_slug_history (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('video', 'photo', 'album', 'sermon')),
  entity_id uuid not null,
  old_slug text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_media_slug_history_lookup
  on public.media_slug_history (entity_type, lower(old_slug));

alter table public.user_profiles add column if not exists session_version integer not null default 1;
alter table public.user_profiles add column if not exists auth_provider text not null default 'email';
alter table public.user_profiles add column if not exists email_verified boolean not null default false;

create table if not exists public.password_reset_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  requested_ip text,
  created_at timestamptz not null default now()
);

create index if not exists idx_password_reset_user on public.password_reset_tokens (user_id, created_at desc);

create table if not exists public.connected_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  provider text not null check (provider in ('google', 'facebook', 'apple', 'microsoft', 'email')),
  provider_account_id text not null,
  provider_email text,
  provider_email_verified boolean not null default false,
  linked_at timestamptz not null default now(),
  unique (provider, provider_account_id)
);

create index if not exists idx_connected_accounts_user on public.connected_accounts (user_id);
