-- ==============================================================================
-- CHRIST TESTAMENT GLOBAL MISSION
-- Migration 002: Permanent Super Administrator (super_admin) & Manager Separation
-- Safe, idempotent migration preserving all existing records and user profiles.
-- ==============================================================================

begin;

-- 1. Safely update role CHECK constraint on public.user_profiles
alter table public.user_profiles drop constraint if exists user_profiles_role_check;
alter table public.user_profiles add constraint user_profiles_role_check check (role in (
  'super_admin',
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

-- 2. Add verification & protection metadata columns safely without losing data
alter table public.user_profiles add column if not exists neon_auth_user_id text;
alter table public.user_profiles add column if not exists email_verified boolean not null default false;
alter table public.user_profiles add column if not exists is_protected boolean not null default false;

alter table public.security_settings add column if not exists super_admin_email text default 'christtestamentglobalmission@gmail.com';

-- 3. Upsert role_permissions definitions (preserving existing non-conflicting roles)
insert into public.role_permissions (role, permissions, description) values
  ('super_admin', '["*"]', 'Permanent Super Administrator with full system authority, security, integrations, and role appointment controls'),
  ('super_administrator', '["*"]', 'Full platform governance, security settings, user roles, and audit logs'),
  ('administrator', '["org.manage","events.manage","attendance.manage","attendance.view_phones","scriptures.manage","leaders.manage","projects.manage","projects.finance","finance.manage","mpesa.manage","impact.manage","minutes.manage","sermons.manage","media.manage","updates.manage","comments.moderate","prayers.view","reports.export","theme.manage","users.manage","users.view_emails","security.manage","records.rectify"]', 'Authorized operational, financial, impact, M-Pesa, and website administrator (cannot modify Super Administrator)'),
  ('manager', '["events.manage","attendance.manage","attendance.view_phones","updates.manage","reports.export","users.manage","users.view_emails","prayers.view"]', 'Membership, login statistics, and approved temporary role manager (cannot appoint or remove Super Administrator)'),
  ('viewer', '["public.view","notes.own"]', 'Standard registered member with private My Notes and profile')
on conflict (role) do update set permissions = excluded.permissions, description = excluded.description;

-- 4. Map designated Super Administrator ONLY if a genuine verified Neon Auth / verified account already exists.
--    Never insert synthetic user rows or invent passwords.
do $$
declare
  v_neon_id text;
  v_neon_verified boolean := false;
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'neon_auth' and table_name = 'user'
  ) then
    execute 'select id::text, coalesce("emailVerified", false) from neon_auth."user" where lower(trim(email)) = $1 limit 1'
      into v_neon_id, v_neon_verified
      using 'christtestamentglobalmission@gmail.com';

    if v_neon_id is not null then
      update public.user_profiles
      set neon_auth_user_id = v_neon_id,
          email_verified = coalesce(email_verified, false) or v_neon_verified,
          role = case when (coalesce(email_verified, false) or v_neon_verified) then 'super_admin' else role end,
          is_protected = case when (coalesce(email_verified, false) or v_neon_verified) then true else is_protected end,
          updated_at = now()
      where lower(trim(email)) = 'christtestamentglobalmission@gmail.com';
    end if;
  end if;

  -- Also upgrade an already-verified user_profiles record matching the designated email
  update public.user_profiles
  set role = 'super_admin',
      is_protected = true,
      updated_at = now()
  where lower(trim(email)) = 'christtestamentglobalmission@gmail.com'
    and email_verified = true
    and role <> 'super_admin';
end $$;

commit;
