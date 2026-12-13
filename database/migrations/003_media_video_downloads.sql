-- ==============================================================================
-- CHRIST TESTAMENT GLOBAL MISSION
-- Migration 003: Photo & Video Compression, Thumbnails, Adaptive Qualities,
-- Processing Statuses, Visibility Controls, and Independent Download Permissions.
-- Safe & idempotent: preserves all existing photos, albums, sermons & users.
-- ==============================================================================

begin;

alter table public.media_gallery
  add column if not exists allow_download boolean not null default true,
  add column if not exists visibility text not null default 'published',
  add column if not exists thumbnail_url text,
  add column if not exists cloudinary_public_id text,
  add column if not exists processing_status text not null default 'ready',
  add column if not exists compression_summary text,
  add column if not exists duration_seconds numeric(10,2),
  add column if not exists width integer,
  add column if not exists height integer,
  add column if not exists file_bytes bigint,
  add column if not exists format text,
  add column if not exists video_variants jsonb not null default '{}'::jsonb;

update public.media_gallery
set visibility = case when is_published = true then 'published' else 'unpublished' end
where visibility is null;

commit;
