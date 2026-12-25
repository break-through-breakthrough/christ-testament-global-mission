-- 006_documents_and_daily_posts_media.sql
-- Platform-wide document attachments across all CTGM sections + rich media on Daily Posts (updates).

create table if not exists public.ctgm_documents (
  id uuid primary key default gen_random_uuid(),
  section text not null check (section in (
    'finance', 'events', 'projects', 'attendance', 'departments',
    'leaders', 'sermons', 'media', 'impact', 'organization', 'minutes', 'administration'
  )),
  record_id text,
  title text not null,
  description text,
  reporting_period text,
  file_name text not null,
  file_ext text not null,
  mime_type text,
  file_bytes bigint,
  file_url text not null,
  cloudinary_public_id text,
  resource_type text not null default 'raw',
  visibility text not null default 'leaders_only' check (visibility in ('published', 'members_only', 'leaders_only', 'unpublished')),
  uploaded_by uuid,
  uploader_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_ctgm_documents_section on public.ctgm_documents (section, created_at desc);

alter table public.updates add column if not exists media_mode text not null default 'text';
alter table public.updates add column if not exists photos jsonb not null default '[]'::jsonb;
alter table public.updates add column if not exists video_url text;
alter table public.updates add column if not exists thumbnail_url text;
alter table public.updates add column if not exists bible_reference text;
alter table public.updates add column if not exists allow_comments boolean not null default true;
alter table public.updates add column if not exists share_count integer not null default 0;
alter table public.updates add column if not exists custom_slug text;
