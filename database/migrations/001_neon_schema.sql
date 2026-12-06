-- ==============================================================================
-- CHRIST TESTAMENT GLOBAL MISSION
-- Neon PostgreSQL Schema (Pure PostgreSQL — No Supabase Dependencies)
-- ==============================================================================

create extension if not exists "pgcrypto";

-- 1. USERS, ROLES & PERMISSIONS
create table if not exists public.user_profiles (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null unique,
  password_hash text,
  avatar_url text,
  role text not null default 'viewer' check (role in (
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
  )),
  department text,
  position_title text,
  custom_permissions jsonb not null default '[]'::jsonb,
  notifications_enabled boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_profiles add column if not exists password_hash text;

create table if not exists public.role_permissions (
  role text primary key,
  permissions jsonb not null default '[]'::jsonb,
  description text
);

insert into public.role_permissions (role, permissions, description) values
  ('super_administrator', '["*"]', 'Full platform governance, security settings, user roles, and audit logs'),
  ('administrator', '["org.manage","events.manage","attendance.manage","attendance.view_phones","scriptures.manage","leaders.manage","projects.manage","projects.finance","finance.manage","mpesa.manage","impact.manage","minutes.manage","sermons.manage","media.manage","updates.manage","comments.moderate","prayers.view","reports.export","theme.manage","users.manage","security.manage","records.rectify"]', 'Full operational, financial, impact, M-Pesa, and editorial management'),
  ('general_secretary', '["events.manage","attendance.manage","attendance.view_phones","updates.manage","leaders.manage","minutes.manage","reports.export","comments.moderate"]', 'Minutes, attendance registers, official notices, and reports'),
  ('treasurer', '["finance.manage","mpesa.manage","projects.finance","minutes.manage","reports.export"]', 'Collections, expenditures, M-Pesa verification, and financial reports'),
  ('pastor_minister', '["scriptures.manage","sermons.manage","prayers.view","impact.manage","minutes.manage","updates.manage"]', 'Word ministry, prayer care, souls saved, and baptisms'),
  ('department_leader', '["media.manage","minutes.manage","events.manage"]', 'Activities, media albums, and leadership coordination'),
  ('authorized_editor', '["scriptures.manage","events.manage","media.manage","sermons.manage","updates.manage","comments.moderate","minutes.manage"]', 'Approved content publishing and media updates'),
  ('viewer', '["public.view","notes.own"]', 'Standard registered member with private My Notes and profile')
on conflict (role) do update set permissions = excluded.permissions, description = excluded.description;

-- 2. SECURITY SETTINGS & AUDIT LOGS
create table if not exists public.security_settings (
  id integer primary key default 1 check (id = 1),
  leadership_code_hash text not null,
  manager_pin_hash text,
  updated_by uuid,
  updated_at timestamptz not null default now()
);

alter table public.security_settings add column if not exists manager_pin_hash text;

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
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
  motto text not null default 'Walk with God, Obey with Humility and Build with Wisdom.',
  vision text not null default 'Transforming our generation into great people by the Gospel.',
  mission text not null default 'Turning an ordinary man into a superbeing by the Gospel.',
  core_values jsonb not null default '["Fellowship — Creating strong spiritual and community bonds among members.","Growth in Word — Teaching and learning the Bible thoroughly for spiritual maturity.","Evangelism — Spreading the Gospel to reach souls and transform communities.","Love and Unity — Encouraging care, compassion, and togetherness among all believers."]'::jsonb,
  ministry_history text not null default 'Christ Testament Global Mission began in April 2022 as a small gathering of five students in a high school called Itete Secondary School, brought together by their shared passion for God and desire to make a meaningful difference. Under the leadership of Ap. Fred Nyongesa (Arch Founder), the group overcame early challenges, welcomed new members, and grew into an influential, impactful Christian ministry marked by love, purpose, and unwavering faith.',
  about_text text not null default 'Christ Testament Global Mission is a Gospel-centered ministry rooted in Scripture, fellowship, evangelism, and servant leadership.',
  statement_of_faith text not null default 'We believe in the Holy Scriptures (Old and New Testaments) as the inspired Word of God, salvation by grace through faith in Jesus Christ, water baptism, the transforming work of the Holy Spirit, and the Great Commission.',
  objectives jsonb not null default '["Fellowship: Creating strong spiritual and community bonds among members.","Growth in Word: Teaching and learning the Bible thoroughly for spiritual maturity.","Evangelism: Spreading the Gospel to reach souls and transform communities.","Love and Unity: Encouraging care, compassion, and togetherness among all believers."]'::jsonb,
  logo_url text,
  logo_width_px integer not null default 48,
  official_email text not null default 'frednyongesa26@gmail.com',
  official_contact_phone text not null default '0742834902',
  physical_location text not null default 'Originated at Itete Secondary School (Official Sanctuary & Ministry Contact: 0742834902)',
  service_times jsonb not null default '[{"day":"Sunday Main Worship","time":"9:00 AM – 12:30 PM"},{"day":"Midweek Word & Prayer","time":"Wednesday 5:30 PM – 7:00 PM"}]'::jsonb,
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
  created_by uuid,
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
  created_by uuid,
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
  phone_number text,
  event_id uuid references public.events(id) on delete set null,
  meeting_title text not null,
  attendance_date date not null,
  status text not null default 'Present' check (status in ('Present', 'Absent', 'Excused')),
  category text not null default 'Member' check (category in ('Member', 'Visitor', 'New Convert', 'Youth', 'Child', 'Minister')),
  remarks text,
  recorded_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (participant_name_normalized, meeting_title, attendance_date)
);
create index if not exists idx_attendance_date on public.attendance_records(attendance_date desc);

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

-- 9. FINANCIAL COLLECTIONS, EXPENDITURES & M-PESA TRANSACTIONS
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
  created_by uuid,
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
  created_by uuid,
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
  verified_by uuid,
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
  created_by uuid,
  created_at timestamptz not null default now()
);

alter table public.ministry_impact add column if not exists created_by uuid;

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
  created_by uuid,
  created_at timestamptz not null default now()
);

alter table public.sermons add column if not exists created_by uuid;

create table if not exists public.media_albums (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  album_date date not null default current_date,
  category text not null default 'Evangelism',
  cover_url text,
  is_published boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.media_albums add column if not exists is_published boolean not null default false;

create table if not exists public.media_gallery (
  id uuid primary key default gen_random_uuid(),
  album_id uuid references public.media_albums(id) on delete set null,
  title text not null,
  category text not null check (category in ('Conferences','Evangelism','Worship','Baptisms','Prayer meetings','Projects','Church activities')),
  media_type text not null default 'image' check (media_type in ('image', 'video')),
  media_url text not null,
  platform text,
  caption text,
  media_date date not null default current_date,
  is_published boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now()
);

alter table public.media_gallery add column if not exists created_by uuid;
alter table public.media_gallery add column if not exists album_id uuid references public.media_albums(id) on delete set null;
alter table public.media_gallery add column if not exists is_published boolean not null default false;

create table if not exists public.leadership_minutes (
  id uuid primary key default gen_random_uuid(),
  meeting_title text not null,
  meeting_date date not null default current_date,
  venue text,
  chairperson text,
  secretary text,
  attendees text,
  agenda text,
  discussions text not null,
  resolutions text,
  action_points text,
  next_meeting_date date,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.updates (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null check (category in ('Ministry announcement','Conference','Evangelism','Project progress','Department update','Prayer announcement','Important notice')),
  body text not null,
  status text not null default 'published' check (status in ('draft', 'scheduled', 'published', 'archived')),
  publish_at timestamptz not null default now(),
  author_name text,
  created_by uuid,
  created_at timestamptz not null default now()
);

alter table public.updates add column if not exists created_by uuid;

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
  user_id uuid not null,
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

-- Seed Initial Brochure Data Idempotently
insert into public.departments (name, leader_name, description, rehearsal_schedule, worship_schedule)
values (
  'Praise and Worship Department',
  'Jack Otieno',
  'Praise and Worship Department led by Coordinator Jack Otieno and Ass. Prudence Shalom, with Rashid Jomo serving on instruments.',
  'Scheduled by Praise & Worship Coordinator',
  'Sunday & Ministry Gatherings'
)
on conflict (name) do nothing;

insert into public.praise_worship_members (full_name, role_instrument, voice_section)
select v.full_name, v.role_instrument, v.voice_section
from (values
  ('Jack Otieno', 'Praise & Worship Coordinator', 'Lead Vocals'),
  ('Prudence Shalom', 'Assistant Praise & Worship Coordinator', 'Vocals'),
  ('Rashid Jomo', 'Instruments / Instrumentalists Lead', 'Instruments')
) as v(full_name, role_instrument, voice_section)
where not exists (select 1 from public.praise_worship_members);

insert into public.leaders (full_name, official_position, hierarchy_rank, department, biography, responsibilities)
select v.full_name, v.official_position, v.hierarchy_rank, v.department, v.biography, v.responsibilities
from (values
  ('Ap. Fred Nyongesa', 'Arch Founder & Spiritual Overseer', 1, 'Executive & Apostolic Oversight', 'Founder of Christ Testament Global Mission (started April 2022 at Itete Secondary School). Official ministry contact: 0742834902 / frednyongesa26@gmail.com.', 'Apostolic oversight, vision stewardship, and global mission direction.'),
  ('Caleb Ouma', 'Group Coordinator', 2, 'Administration & Coordination', 'Coordinator of CTGM Group Ministry operations.', 'Central group coordination and leadership communication.'),
  ('Vivian Adhis', 'Assistant Group Coordinator', 3, 'Administration & Coordination', 'Assistant Coordinator of CTGM Group Ministry operations.', 'Supports group coordination and fellowship logistics.'),
  ('David Otieno', 'Overseer', 4, 'Pastoral & General Oversight', 'Ministry Overseer supporting doctrine and fellowship.', 'General spiritual oversight and accountability.'),
  ('Sharon Rose', 'Assistant Overseer', 5, 'Pastoral & General Oversight', 'Assistant Ministry Overseer.', 'Supports pastoral care and assembly coordination.'),
  ('Reagan Omondi', 'Intercessory Coordinator', 6, 'Intercessory Ministry', 'Leads the CTGM intercessory team.', 'Prayer meetings and intercessory mobilization.'),
  ('Grace Wanjiku', 'Intercessory Assistant', 7, 'Intercessory Ministry', 'Assistant coordinator in Intercessory Ministry.', 'Supports prayer chains and vigils.'),
  ('Jack Otieno', 'Praise and Worship Coordinator', 8, 'Praise & Worship', 'Leads praise and worship ministry.', 'Leads worship services and team readiness.'),
  ('Prudence Shalom', 'Ass. Praise and Worship Coordinator', 9, 'Praise & Worship', 'Assistant coordinator for praise and worship.', 'Assists worship scheduling and vocal direction.'),
  ('Rashid Jomo', 'Instruments Minister', 10, 'Praise & Worship', 'Instrumentalists lead in the Praise & Worship Department.', 'Coordinates instruments and live worship sound.'),
  ('Samuel Mutua', 'Prayer Coordinator', 11, 'Prayer Department', 'Coordinates ministry prayer sessions.', 'Guides corporate prayer calendars.'),
  ('Faith Chebet', 'Assistant Prayer Coordinator', 12, 'Prayer Department', 'Supports ministry prayer sessions.', 'Assists in prayer follow-up and intercession.'),
  ('Brian Kimani', 'Bible Study Coordinator', 13, 'Word & Discipleship', 'Leads CTGM Bible study lessons.', 'Prepares Bible study guides and teaching.'),
  ('Mercy Wambui', 'Assistant Bible Study Coordinator', 14, 'Word & Discipleship', 'Supports Bible study groups.', 'Coordinates small study circles.'),
  ('Emmanuel Kiprop', 'Evangelism Coordinator', 15, 'Evangelism & Outreach', 'Leads Gospel crusades and outreach.', 'Organizes evangelistic missions and follow-up.'),
  ('Ruth Achieng', 'Assistant Evangelism Coordinator', 16, 'Evangelism & Outreach', 'Supports outreach and soul-winning follow-up.', 'Coordinates new convert care.'),
  ('Daniel Njoroge', 'Choir Director', 17, 'Music & Choir', 'Directs CTGM choir rehearsals.', 'Choir arrangements and ministrations.'),
  ('Esther Atieno', 'Assistant Choir Director', 18, 'Music & Choir', 'Assists CTGM choir training.', 'Section rehearsals and attendance.'),
  ('Peter Ochieng', 'Technical & Media Lead', 19, 'Media & Technical', 'Oversees sound and media outreach.', 'Audio, projection, and online broadcast.'),
  ('Lydia Muthoni', 'Hospitality Coordinator', 20, 'Hospitality & Welfare', 'Coordinates hospitality and visitor care.', 'Welcoming guests and fellowship meals.'),
  ('Joseph Karanja', 'Ushering Coordinator', 21, 'Ushering & Order', 'Coordinates ushering during services.', 'Sanctuary order and seating.'),
  ('Beatrice Wanjala', 'Treasurer', 22, 'Finance & Stewardship', 'Stewards ministry funds transparently.', 'Financial record keeping and verification.'),
  ('Stephen Mwangi', 'Youth Coordinator', 23, 'Youth Ministry', 'Mentors youth and students.', 'Youth fellowships and discipleship.'),
  ('Joyline Chepkoech', 'Discipline & Order Officer', 24, 'Fellowship Care', 'Encourages godly conduct and unity.', 'Helps maintain fellowship harmony.')
) as v(full_name, official_position, hierarchy_rank, department, biography, responsibilities)
where not exists (select 1 from public.leaders);

-- Requirements 13, 14 & 15: Persistent login stats, temporary roles, and mobile Web Push notifications
alter table public.user_profiles add column if not exists last_login_at timestamptz;
alter table public.user_profiles add column if not exists login_count integer not null default 0;
alter table public.user_profiles add column if not exists previous_role text;
alter table public.user_profiles add column if not exists previous_custom_permissions jsonb;
alter table public.user_profiles add column if not exists role_temp_start_at timestamptz;
alter table public.user_profiles add column if not exists role_temp_expires_at timestamptz;
alter table public.user_profiles add column if not exists notification_preferences jsonb not null default '{"messages":true,"announcements":true,"devotions":true,"sermons":true,"events":true,"prayer_reminders":true,"leadership_notices":true}'::jsonb;

alter table public.security_settings add column if not exists vapid_public_key text;
alter table public.security_settings add column if not exists vapid_private_key text;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.user_profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  preferences jsonb not null default '{"messages":true,"announcements":true,"devotions":true,"sermons":true,"events":true,"prayer_reminders":true,"leadership_notices":true}'::jsonb,
  is_active boolean not null default true,
  last_used_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  category text not null default 'announcements',
  target_url text not null default '/',
  audience text not null default 'all',
  recipient_user_id uuid references public.user_profiles(id) on delete cascade,
  sender_id uuid,
  sender_name text,
  dedupe_key text,
  delivered_count integer not null default 0,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_notifications_dedupe_key on public.notifications (dedupe_key) where dedupe_key is not null;
