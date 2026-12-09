-- ==============================================================================
-- CHRIST TESTAMENT GLOBAL MISSION
-- Migration 002: Section Visibility Controls, Editable Scripture Prayers,
-- Project & Impact Visibility, and Manager Role Support.
-- Safe & idempotent: preserves all existing users, permissions, and records.
-- ==============================================================================

begin;

-- 1. Support 'manager' role cleanly in user_profiles & role_permissions
alter table public.user_profiles add column if not exists neon_auth_user_id text;
alter table public.user_profiles drop constraint if exists user_profiles_role_check;
alter table public.user_profiles add constraint user_profiles_role_check check (role in (
  'super_administrator',
  'administrator',
  'manager',
  'general_secretary',
  'treasurer',
  'pastor_minister',
  'department_leader',
  'authorized_editor',
  'viewer'
));

insert into public.role_permissions (role, permissions, description) values
  ('manager', '["users.manage","attendance.manage","events.manage","updates.manage","reports.export","prayers.view"]', 'Authorized Manager Portal coordinator for membership & section responsibilities')
on conflict (role) do update set permissions = excluded.permissions, description = excluded.description;

-- 2. Section-level publishing visibility on organization_settings
alter table public.organization_settings
  add column if not exists section_visibility jsonb not null default '{"scriptures":"published","events":"published","projects":"published","sermons":"published","media":"published","updates":"published","impact":"published","leaders":"published","giving":"published"}'::jsonb;

-- 3. Daily Scriptures + Editable Prayers & visibility
alter table public.scriptures add column if not exists prayer_title text;
alter table public.scriptures add column if not exists prayer_points jsonb not null default '[]'::jsonb;
alter table public.scriptures add column if not exists prayer_text text;
alter table public.scriptures add column if not exists contributor_name text;
alter table public.scriptures add column if not exists visibility text not null default 'published';

-- 4. Events & Sermons publication visibility
alter table public.events add column if not exists visibility text not null default 'published';
alter table public.sermons add column if not exists visibility text not null default 'published';

-- 5. Ministry Projects visibility ('published', 'leaders_only', 'unpublished')
alter table public.projects add column if not exists visibility text not null default 'published';

-- 6. Ministry Impact Records rich details, photos & 3-tier visibility
alter table public.ministry_impact add column if not exists title text;
alter table public.ministry_impact add column if not exists description text;
alter table public.ministry_impact add column if not exists category text not null default 'Outreach & Salvation';
alter table public.ministry_impact add column if not exists photos jsonb not null default '[]'::jsonb;
alter table public.ministry_impact add column if not exists visibility text not null default 'published';
alter table public.ministry_impact drop constraint if exists ministry_impact_record_type_check;
alter table public.ministry_impact add constraint ministry_impact_record_type_check
  check (record_type in ('salvation', 'baptism', 'outreach', 'welfare', 'testimony'));

update public.ministry_impact
set visibility = case when approved_for_aggregate = true then 'published' else 'leaders_only' end
where visibility is null;

-- 7. Link official CTGM Gmail cleanly when an existing profile uses it
update public.user_profiles
set position_title = coalesce(nullif(position_title, ''), 'Authorized CTGM Manager')
where lower(trim(email)) = 'christtestamentglobalmission@gmail.com';

commit;
