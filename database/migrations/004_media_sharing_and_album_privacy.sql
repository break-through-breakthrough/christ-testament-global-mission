-- ==============================================================================
-- CHRIST TESTAMENT GLOBAL MISSION
-- Migration 004: Independent Video Share Permission & Group Album Privacy
-- Safe & idempotent: preserves all existing albums, media items & permissions.
-- ==============================================================================

begin;

-- 1. Independent sharing control on individual media items
alter table public.media_gallery
  add column if not exists allow_share boolean not null default true;

-- 2. Group photo album privacy, event linkage & download/share permissions
alter table public.media_albums
  add column if not exists event_name text,
  add column if not exists visibility text not null default 'unpublished',
  add column if not exists allow_share boolean not null default true,
  add column if not exists allow_download boolean not null default true;

update public.media_albums
set visibility = case when is_published = true then 'published' else 'unpublished' end
where visibility is null or (is_published = true and visibility = 'unpublished');

commit;
