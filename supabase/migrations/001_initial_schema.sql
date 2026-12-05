-- ==============================================================================
-- CHRIST TESTAMENT GLOBAL MISSION
-- Supabase PostgreSQL Schema, Role-Based Access Control (RBAC), RLS & Storage
-- ==============================================================================

create extension if not exists "pgcrypto";

-- 1. ROLES & PERMISSIONS
create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null,
  avatar_url text,
  role text not null default 'viewer' check (role in (
    'super_administrator',
    'administrator',
    'general_secretary',
    'treasurer',
    'pastor_minister',
    'department_leader',
    'authorized_editor',
    'viewer'
  )),
  department text,
  position_title text,
  custom_permissions jsonb not null default '[]'::jsonb,
  notifications_enabled boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.role_permissions (
  role text primary key,
  permissions jsonb not null default '[]'::jsonb,
  description text
);

insert into public.role_permissions (role, permissions, description) values
  ('super_administrator', '["*"]', 'Full platform governance, security settings, user roles, and audit logs'),
  ('administrator', '["org.manage","events.manage","attendance.manage","attendance.view_phones","scriptures.manage","leaders.manage","departments.manage","projects.manage","sermons.manage","media.manage","updates.manage","comments.moderate","prayers.view","reports.export","theme.manage","users.manage","security.manage"]', 'Full operational and editorial management'),
  ('general_secretary', '["events.manage","attendance.manage","attendance.view_phones","updates.manage","leaders.manage","reports.export","comments.moderate"]', 'Minutes, attendance registers, official notices, and reports'),
  ('treasurer', '["finance.manage","mpesa.manage","projects.finance","reports.export"]', 'Collections, expenditures, M-Pesa verification, and financial reports'),
  ('pastor_minister', '["scriptures.manage","sermons.manage","prayers.view","impact.manage","events.view","updates.manage"]', 'Word ministry, prayer care, souls saved, and baptisms'),
  ('department_leader', '["praise_worship.manage","departments.manage","events.view","media.manage"]', 'Departmental rosters, rehearsals, worship schedules, and activities'),
  ('authorized_editor', '["scriptures.manage","events.manage","media.manage","sermons.manage","updates.manage","comments.moderate"]', 'Approved content publishing and media updates'),
  ('viewer', '["public.view","notes.own"]', 'Standard registered member with private My Notes and profile')
on conflict (role) do nothing;

-- Helper functions for RLS
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.user_profiles where id = auth.uid() and is_active = true;
$$;

create or replace function public.is_leadership()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() in (
    'super_administrator','administrator','general_secretary','treasurer',
    'pastor_minister','department_leader','authorized_editor'
  ), false);
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() in ('super_administrator','administrator'), false);
$$;

create or replace function public.is_finance_officer()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() in ('super_administrator','administrator','treasurer'), false);
$$;

-- 2. SECURITY SETTINGS & AUDIT LOGS (Strictly Server / Admin Only)
create table if not exists public.security_settings (
  id integer primary key default 1 check (id = 1),
  leadership_code_hash text not null,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id),
  actor_email text,
  actor_role text,
  action text not null,
  target_table text,
  target_id text,
  details jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 3. ORGANIZATION SETTINGS, BRANDING, M-PESA CONFIG & THEME
create table if not exists public.organization_settings (
  id integer primary key default 1 check (id = 1),
  name text not null default 'CHRIST TESTAMENT GLOBAL MISSION',
  short_name text not null default 'CTGM',
  motto text not null default '[Editable Placeholder — Enter Official Ministry Motto]',
  vision text not null default '[Editable Placeholder — Enter Official Ministry Vision in Leadership Studio]',
  mission text not null default '[Editable Placeholder — Enter Official Ministry Mission in Leadership Studio]',
  core_values jsonb not null default '["[Editable Placeholder — Core Value 1]","[Editable Placeholder — Core Value 2]","[Editable Placeholder — Core Value 3]"]'::jsonb,
  ministry_history text not null default '[Editable Placeholder — Enter Official Ministry History in Leadership Studio]',
  about_text text not null default '[Editable Placeholder — Enter About Christ Testament Global Mission]',
  statement_of_faith text not null default '[Editable Placeholder — Enter Statement of Faith in Leadership Studio]',
  objectives jsonb not null default '["[Editable Placeholder — Ministry Objective 1]","[Editable Placeholder — Ministry Objective 2]"]'::jsonb,
  logo_url text,
  logo_width_px integer not null default 48,
  official_email text not null default '[Editable Placeholder — Official Email]',
  official_contact_phone text not null default '[Editable Placeholder — Official Contact Number for Further Information]',
  physical_location text not null default '[Editable Placeholder — Official Sanctuary / Headquarters Address]',
  service_times jsonb not null default '[]'::jsonb,
  social_links jsonb not null default '{"youtube":"","facebook":"","whatsapp_channel":"","instagram":""}'::jsonb,
  mpesa_config jsonb not null default '{"paybill_number":"","paybill_account_label":"","till_number":"","till_name":"","treasurer_name":"","treasurer_public_payment_number":"","treasurer_number_approved_public":false,"other_methods":""}'::jsonb,
  theme_config jsonb not null default '{"mode":"light","primary":"#1E293B","secondary":"#8B6F3E","accent":"#8B6F3E","background":"#FAF9F6","surface":"#FFFFFF","text":"#18181B","navigation":"#161E2E","buttons":"#1E293B","footer":"#111827","font_scale":"standard"}'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.organization_settings (id) values (1) on conflict (id) do nothing;

-- 4. DAILY SCRIPTURES & TRANSLATIONS
create table if not exists public.scriptures (
  id uuid primary key default gen_random_uuid(),
  bible_book text not null,
  chapter_verse text not null,
  scripture_text text not null,
  translation text not null default 'KJV',
  copyright_notice text,
  scripture_date date not null,
  reflection text,
  is_scheduled boolean not null default true,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists idx_scriptures_date on public.scriptures(scripture_date desc);

-- 5. LEADERS & DEPARTMENTS
create table if not exists public.leaders (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  official_position text not null,
  hierarchy_rank integer not null default 10,
  department text not null,
  photo_url text,
  biography text,
  responsibilities text,
  ministry_experience text,
  approved_public_contact text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  leader_name text,
  description text,
  rehearsal_schedule text,
  worship_schedule text,
  created_at timestamptz not null default now()
);

create table if not exists public.praise_worship_members (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  role_instrument text not null,
  voice_section text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.praise_worship_songs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  musical_key text,
  tempo text,
  lead_minister text,
  scheduled_date date,
  notes text,
  created_at timestamptz not null default now()
);

-- 6. EVENTS & POSTERS
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  theme text,
  event_date date not null,
  start_time text,
  end_time text,
  venue text not null,
  main_speaker text,
  participating_ministers jsonb not null default '[]'::jsonb,
  poster_url text,
  poster_position text not null default 'center center',
  additional_photos jsonb not null default '[]'::jsonb,
  video_links jsonb not null default '[]'::jsonb,
  status text not null default 'upcoming' check (status in ('upcoming', 'past', 'cancelled')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists idx_events_date on public.events(event_date desc);

-- 7. ATTENDANCE REGISTER (STRICT PHONE PRIVACY)
create table if not exists public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  participant_name text not null,
  participant_name_normalized text generated always as (lower(trim(participant_name))) stored,
  church_name text not null,
  church_location text,
  phone_number text, -- STRICTLY RESTRICTED: NEVER EXPOSED TO PUBLIC
  event_id uuid references public.events(id) on delete set null,
  meeting_title text not null,
  attendance_date date not null,
  status text not null default 'Present' check (status in ('Present', 'Absent', 'Excused')),
  category text not null default 'Member' check (category in ('Member', 'Visitor', 'New Convert', 'Youth', 'Child', 'Minister')),
  remarks text,
  recorded_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (participant_name_normalized, meeting_title, attendance_date)
);
create index if not exists idx_attendance_date on public.attendance_records(attendance_date desc);

-- Safe Public Attendance View (Explicitly omits phone_number at database level)
create or replace view public.public_attendance_view as
select
  id,
  participant_name,
  church_name,
  church_location,
  event_id,
  meeting_title,
  attendance_date,
  status,
  category
from public.attendance_records;

-- 8. PROJECTS
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  location text,
  objectives text,
  project_leader text,
  budget_kes numeric(14,2) not null default 0,
  start_date date,
  expected_completion_date date,
  photos jsonb not null default '[]'::jsonb,
  videos jsonb not null default '[]'::jsonb,
  progress_reports jsonb not null default '[]'::jsonb,
  status text not null default 'active' check (status in ('planned', 'active', 'completed')),
  created_at timestamptz not null default now()
);

-- 9. FINANCIAL COLLECTIONS, EXPENDITURES & M-PESA TRANSACTIONS (Treasurer / Admin Only)
create table if not exists public.financial_collections (
  id uuid primary key default gen_random_uuid(),
  collection_date date not null,
  category text not null check (category in ('Missions','Evangelism','Conferences','Projects','Offerings','Donations','Fundraising','Other')),
  amount_kes numeric(14,2) not null check (amount_kes > 0),
  event_id uuid references public.events(id) on delete set null,
  project_id uuid references public.projects(id) on delete set null,
  payment_method text not null,
  reference text not null,
  treasurer_responsible text,
  verified boolean not null default false,
  remarks text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.financial_expenditures (
  id uuid primary key default gen_random_uuid(),
  expenditure_date date not null,
  purpose text not null,
  amount_kes numeric(14,2) not null check (amount_kes > 0),
  recipient_supplier text not null,
  responsible_person text not null,
  event_id uuid references public.events(id) on delete set null,
  project_id uuid references public.projects(id) on delete set null,
  receipt_url text,
  remarks text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.mpesa_transactions (
  id uuid primary key default gen_random_uuid(),
  merchant_request_id text,
  checkout_request_id text unique,
  category text not null,
  payment_channel text not null,
  amount_kes numeric(14,2) not null,
  phone_number text not null,
  project_id uuid references public.projects(id) on delete set null,
  event_id uuid references public.events(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'failed', 'cancelled')),
  mpesa_receipt_number text,
  result_desc text,
  treasurer_verified boolean not null default false,
  verified_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 10. MINISTRY IMPACT (SOULS SAVED & BAPTISMS)
create table if not exists public.ministry_impact (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.events(id) on delete set null,
  record_type text not null check (record_type in ('salvation', 'baptism')),
  record_date date not null,
  location text not null,
  count integer not null default 1 check (count >= 0),
  minister_responsible text,
  follow_up_progress text,
  private_notes text,
  approved_for_aggregate boolean not null default true,
  created_at timestamptz not null default now()
);

-- 11. SERMONS, MEDIA GALLERY, UPDATES, PRAYER REQUESTS, COMMENTS, MY NOTES, CONTACT
create table if not exists public.sermons (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  preacher text not null,
  sermon_date date not null,
  bible_reference text,
  description text,
  youtube_url text,
  facebook_url text,
  audio_url text,
  sermon_notes text,
  category text not null default 'General',
  created_at timestamptz not null default now()
);

create table if not exists public.media_gallery (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null check (category in ('Conferences','Evangelism','Worship','Baptisms','Prayer meetings','Projects','Church activities')),
  media_type text not null default 'image' check (media_type in ('image', 'video')),
  media_url text not null,
  platform text,
  caption text,
  media_date date not null default current_date,
  created_at timestamptz not null default now()
);

create table if not exists public.updates (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null check (category in ('Ministry announcement','Conference','Evangelism','Project progress','Department update','Prayer announcement','Important notice')),
  body text not null,
  status text not null default 'published' check (status in ('draft', 'scheduled', 'published', 'archived')),
  publish_at timestamptz not null default now(),
  author_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.prayer_requests (
  id uuid primary key default gen_random_uuid(),
  submitter_name text,
  category text not null,
  request_text text not null,
  request_date date not null default current_date,
  is_public_approved boolean not null default false,
  status text not null default 'received' check (status in ('received', 'praying', 'answered')),
  created_at timestamptz not null default now()
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('event', 'sermon', 'update', 'post')),
  target_id text not null,
  parent_id uuid references public.comments(id) on delete cascade,
  author_name text not null,
  body text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'reported')),
  created_at timestamptz not null default now()
);

create table if not exists public.user_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  scripture_reference text,
  category text not null default 'Bible Study',
  content text not null,
  is_shared boolean not null default false,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  sender_name text not null,
  sender_email text,
  subject text,
  message text not null,
  created_at timestamptz not null default now()
);

-- ==============================================================================
-- ENABLE ROW LEVEL SECURITY (RLS) ON ALL TABLES
-- ==============================================================================
alter table public.user_profiles enable row level security;
alter table public.role_permissions enable row level security;
alter table public.security_settings enable row level security;
alter table public.audit_logs enable row level security;
alter table public.organization_settings enable row level security;
alter table public.scriptures enable row level security;
alter table public.leaders enable row level security;
alter table public.departments enable row level security;
alter table public.praise_worship_members enable row level security;
alter table public.praise_worship_songs enable row level security;
alter table public.events enable row level security;
alter table public.attendance_records enable row level security;
alter table public.projects enable row level security;
alter table public.financial_collections enable row level security;
alter table public.financial_expenditures enable row level security;
alter table public.mpesa_transactions enable row level security;
alter table public.ministry_impact enable row level security;
alter table public.sermons enable row level security;
alter table public.media_gallery enable row level security;
alter table public.updates enable row level security;
alter table public.prayer_requests enable row level security;
alter table public.comments enable row level security;
alter table public.user_notes enable row level security;
alter table public.contact_messages enable row level security;

-- Policies (Idempotent: safe to re-run)
drop policy if exists "Users view own profile or admins view all" on public.user_profiles;
create policy "Users view own profile or admins view all" on public.user_profiles
  for select using (auth.uid() = id or public.is_admin());
drop policy if exists "Users update own profile" on public.user_profiles;
create policy "Users update own profile" on public.user_profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);
drop policy if exists "Admins manage profiles" on public.user_profiles;
create policy "Admins manage profiles" on public.user_profiles
  for all using (public.is_admin());

drop policy if exists "Anyone reads role permissions" on public.role_permissions;
create policy "Anyone reads role permissions" on public.role_permissions for select using (true);

-- Security settings & audit logs: ONLY Admins (never anon/viewers)
drop policy if exists "Admins manage security settings" on public.security_settings;
create policy "Admins manage security settings" on public.security_settings for all using (public.is_admin());
drop policy if exists "Admins read audit logs" on public.audit_logs;
create policy "Admins read audit logs" on public.audit_logs for select using (public.is_admin());
drop policy if exists "Leadership inserts audit logs" on public.audit_logs;
create policy "Leadership inserts audit logs" on public.audit_logs for insert with check (public.is_leadership());

-- Public read + Leadership write tables
drop policy if exists "Public read org settings" on public.organization_settings;
create policy "Public read org settings" on public.organization_settings for select using (true);
drop policy if exists "Leadership write org settings" on public.organization_settings;
create policy "Leadership write org settings" on public.organization_settings for all using (public.is_admin());

drop policy if exists "Public read scriptures" on public.scriptures;
create policy "Public read scriptures" on public.scriptures for select using (true);
drop policy if exists "Leadership write scriptures" on public.scriptures;
create policy "Leadership write scriptures" on public.scriptures for all using (public.is_leadership());

drop policy if exists "Public read leaders" on public.leaders;
create policy "Public read leaders" on public.leaders for select using (is_active = true or public.is_leadership());
drop policy if exists "Leadership write leaders" on public.leaders;
create policy "Leadership write leaders" on public.leaders for all using (public.is_leadership());

drop policy if exists "Public read departments" on public.departments;
create policy "Public read departments" on public.departments for select using (true);
drop policy if exists "Leadership write departments" on public.departments;
create policy "Leadership write departments" on public.departments for all using (public.is_leadership());

drop policy if exists "Public read worship members" on public.praise_worship_members;
create policy "Public read worship members" on public.praise_worship_members for select using (true);
drop policy if exists "Leadership write worship members" on public.praise_worship_members;
create policy "Leadership write worship members" on public.praise_worship_members for all using (public.is_leadership());

drop policy if exists "Public read worship songs" on public.praise_worship_songs;
create policy "Public read worship songs" on public.praise_worship_songs for select using (true);
drop policy if exists "Leadership write worship songs" on public.praise_worship_songs;
create policy "Leadership write worship songs" on public.praise_worship_songs for all using (public.is_leadership());

drop policy if exists "Public read events" on public.events;
create policy "Public read events" on public.events for select using (true);
drop policy if exists "Leadership write events" on public.events;
create policy "Leadership write events" on public.events for all using (public.is_leadership());

-- Attendance: STRICTLY leadership only on base table (contains phone_number)
drop policy if exists "Leadership manages attendance" on public.attendance_records;
create policy "Leadership manages attendance" on public.attendance_records for all using (public.is_leadership());

drop policy if exists "Public read projects" on public.projects;
create policy "Public read projects" on public.projects for select using (true);
drop policy if exists "Leadership write projects" on public.projects;
create policy "Leadership write projects" on public.projects for all using (public.is_leadership());

-- Financial tables: STRICTLY Finance Officers / Admins only
drop policy if exists "Finance officers manage collections" on public.financial_collections;
create policy "Finance officers manage collections" on public.financial_collections for all using (public.is_finance_officer());
drop policy if exists "Finance officers manage expenditures" on public.financial_expenditures;
create policy "Finance officers manage expenditures" on public.financial_expenditures for all using (public.is_finance_officer());
drop policy if exists "Finance officers view mpesa tx" on public.mpesa_transactions;
create policy "Finance officers view mpesa tx" on public.mpesa_transactions for select using (public.is_finance_officer());

drop policy if exists "Public aggregate or leadership impact" on public.ministry_impact;
create policy "Public aggregate or leadership impact" on public.ministry_impact
  for select using (approved_for_aggregate = true or public.is_leadership());
drop policy if exists "Leadership write impact" on public.ministry_impact;
create policy "Leadership write impact" on public.ministry_impact for all using (public.is_leadership());

drop policy if exists "Public read sermons" on public.sermons;
create policy "Public read sermons" on public.sermons for select using (true);
drop policy if exists "Leadership write sermons" on public.sermons;
create policy "Leadership write sermons" on public.sermons for all using (public.is_leadership());

drop policy if exists "Public read media" on public.media_gallery;
create policy "Public read media" on public.media_gallery for select using (true);
drop policy if exists "Leadership write media" on public.media_gallery;
create policy "Leadership write media" on public.media_gallery for all using (public.is_leadership());

drop policy if exists "Public read published updates" on public.updates;
create policy "Public read published updates" on public.updates
  for select using ((status = 'published' and publish_at <= now()) or public.is_leadership());
drop policy if exists "Leadership write updates" on public.updates;
create policy "Leadership write updates" on public.updates for all using (public.is_leadership());

drop policy if exists "Public insert prayer requests" on public.prayer_requests;
create policy "Public insert prayer requests" on public.prayer_requests for insert with check (true);
drop policy if exists "Approved public or leadership read prayers" on public.prayer_requests;
create policy "Approved public or leadership read prayers" on public.prayer_requests
  for select using (is_public_approved = true or public.is_leadership());
drop policy if exists "Leadership moderate prayers" on public.prayer_requests;
create policy "Leadership moderate prayers" on public.prayer_requests for update using (public.is_leadership());
drop policy if exists "Leadership delete prayers" on public.prayer_requests;
create policy "Leadership delete prayers" on public.prayer_requests for delete using (public.is_leadership());

drop policy if exists "Public read approved comments" on public.comments;
create policy "Public read approved comments" on public.comments
  for select using (status = 'approved' or public.is_leadership());
drop policy if exists "Public submit comments" on public.comments;
create policy "Public submit comments" on public.comments for insert with check (status = 'pending');
drop policy if exists "Leadership moderate comments" on public.comments;
create policy "Leadership moderate comments" on public.comments for update using (public.is_leadership());
drop policy if exists "Leadership delete comments" on public.comments;
create policy "Leadership delete comments" on public.comments for delete using (public.is_leadership());

drop policy if exists "Users manage own private notes" on public.user_notes;
create policy "Users manage own private notes" on public.user_notes
  for all using (auth.uid() = user_id or is_shared = true);

drop policy if exists "Public send contact message" on public.contact_messages;
create policy "Public send contact message" on public.contact_messages for insert with check (true);
drop policy if exists "Leadership read contact messages" on public.contact_messages;
create policy "Leadership read contact messages" on public.contact_messages for select using (public.is_leadership());

-- ==============================================================================
-- SUPABASE STORAGE BUCKETS
-- ==============================================================================
insert into storage.buckets (id, name, public) values
  ('logos', 'logos', true),
  ('event-posters', 'event-posters', true),
  ('media-gallery', 'media-gallery', true),
  ('avatars', 'avatars', true),
  ('receipts', 'receipts', false)
on conflict (id) do nothing;

drop policy if exists "Public read public buckets" on storage.objects;
create policy "Public read public buckets" on storage.objects
  for select using (bucket_id in ('logos', 'event-posters', 'media-gallery', 'avatars'));

drop policy if exists "Leadership upload public buckets" on storage.objects;
create policy "Leadership upload public buckets" on storage.objects
  for insert with check (
    bucket_id in ('logos', 'event-posters', 'media-gallery', 'avatars', 'receipts')
    and (auth.role() = 'authenticated')
  );
