import { neonConfig, Pool, types } from '@neondatabase/serverless';

// Keep PostgreSQL DATE (OID 1082) as 'YYYY-MM-DD' strings instead of UTC Date objects
types.setTypeParser(1082, (val: string) => val);

// Send pool.query() over low-latency HTTPS fetch in serverless & local environments
neonConfig.poolQueryViaFetch = true;

declare global {
  var __ctgmNeonPool: Pool | undefined;
  var __ctgmSchemaReady: Promise<void> | undefined;
}

export function getDatabaseUrl(): string {
  const candidates = [
    process.env.DATABASE_URL,
    process.env.NEON_DATABASE_URL,
    process.env.POSTGRES_URL,
  ];
  for (const raw of candidates) {
    const val = raw?.trim();
    if (val && !val.includes('YOUR_') && val.startsWith('postgres')) {
      return val;
    }
  }
  return '';
}

export function isDatabaseConfigured(): boolean {
  return Boolean(getDatabaseUrl());
}

export function getPool(): Pool {
  const url = getDatabaseUrl();
  if (!url) {
    throw new Error(
      'Neon database is not configured. Add DATABASE_URL to .env.local or Vercel Environment Variables.'
    );
  }
  if (!globalThis.__ctgmNeonPool) {
    globalThis.__ctgmNeonPool = new Pool({ connectionString: url });
  }
  return globalThis.__ctgmNeonPool;
}

const BOOTSTRAP_STATEMENTS: string[] = [
  `create extension if not exists "pgcrypto"`,
  `create table if not exists public.user_profiles (
    id uuid primary key default gen_random_uuid(),
    full_name text not null,
    email text not null unique,
    password_hash text,
    avatar_url text,
    role text not null default 'viewer',
    department text,
    position_title text,
    custom_permissions jsonb not null default '[]'::jsonb,
    notifications_enabled boolean not null default true,
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`,
  `alter table public.user_profiles add column if not exists password_hash text`,
  `alter table public.user_profiles alter column id set default gen_random_uuid()`,
  `alter table public.user_profiles drop constraint if exists user_profiles_id_fkey`,
  `alter table public.user_profiles add column if not exists last_login_at timestamptz`,
  `alter table public.user_profiles add column if not exists login_count integer not null default 0`,
  `alter table public.user_profiles add column if not exists previous_role text`,
  `alter table public.user_profiles add column if not exists previous_custom_permissions jsonb`,
  `alter table public.user_profiles add column if not exists role_temp_start_at timestamptz`,
  `alter table public.user_profiles add column if not exists role_temp_expires_at timestamptz`,
  `alter table public.user_profiles add column if not exists notification_preferences jsonb not null default '{"messages":true,"announcements":true,"devotions":true,"sermons":true,"events":true,"prayer_reminders":true,"leadership_notices":true}'::jsonb`,
  `alter table public.user_profiles add column if not exists neon_auth_user_id text`,
  `alter table public.user_profiles drop constraint if exists user_profiles_role_check`,
  `alter table public.user_profiles add constraint user_profiles_role_check check (role in ('super_administrator','administrator','manager','general_secretary','treasurer','pastor_minister','department_leader','authorized_editor','viewer'))`,
  `create unique index if not exists idx_user_profiles_lower_email on public.user_profiles (lower(email))`,
  `create table if not exists public.role_permissions (
    role text primary key,
    permissions jsonb not null default '[]'::jsonb,
    description text
  )`,
  `insert into public.role_permissions (role, permissions, description) values
    ('super_administrator', '["*"]', 'Full platform governance, security settings, user roles, and audit logs'),
    ('administrator', '["org.manage","events.manage","attendance.manage","attendance.view_phones","scriptures.manage","leaders.manage","projects.manage","projects.finance","finance.manage","mpesa.manage","impact.manage","minutes.manage","sermons.manage","media.manage","updates.manage","comments.moderate","prayers.view","reports.export","theme.manage","users.manage","security.manage","records.rectify"]', 'Full operational, financial, impact, M-Pesa, and editorial management'),
    ('manager', '["users.manage","attendance.manage","events.manage","updates.manage","reports.export","prayers.view"]', 'Manager Portal coordinator for membership & section responsibilities'),
    ('general_secretary', '["events.manage","attendance.manage","attendance.view_phones","updates.manage","leaders.manage","minutes.manage","reports.export","comments.moderate"]', 'Minutes, attendance registers, official notices, and reports'),
    ('treasurer', '["finance.manage","mpesa.manage","projects.finance","minutes.manage","reports.export"]', 'Collections, expenditures, M-Pesa verification, and financial reports'),
    ('pastor_minister', '["scriptures.manage","sermons.manage","prayers.view","impact.manage","minutes.manage","updates.manage"]', 'Word ministry, prayer care, souls saved, and baptisms'),
    ('department_leader', '["media.manage","minutes.manage","events.manage"]', 'Activities, media albums, and leadership coordination'),
    ('authorized_editor', '["scriptures.manage","events.manage","media.manage","sermons.manage","updates.manage","comments.moderate","minutes.manage"]', 'Approved content publishing and media updates'),
    ('viewer', '["public.view","notes.own"]', 'Standard registered member with private My Notes and profile')
  on conflict (role) do update set permissions = excluded.permissions, description = excluded.description`,
  `create table if not exists public.security_settings (
    id integer primary key default 1 check (id = 1),
    leadership_code_hash text not null,
    manager_pin_hash text,
    updated_by uuid,
    updated_at timestamptz not null default now()
  )`,
  `alter table public.security_settings add column if not exists manager_pin_hash text`,
  `alter table public.security_settings add column if not exists vapid_public_key text`,
  `alter table public.security_settings add column if not exists vapid_private_key text`,
  `create table if not exists public.audit_logs (
    id uuid primary key default gen_random_uuid(),
    actor_id uuid,
    actor_email text,
    actor_role text,
    action text not null,
    target_table text,
    target_id text,
    details jsonb default '{}'::jsonb,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists public.organization_settings (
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
  )`,
  `insert into public.organization_settings (id) values (1) on conflict (id) do nothing`,
  `create table if not exists public.scriptures (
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
  )`,
  `create index if not exists idx_scriptures_date on public.scriptures(scripture_date desc)`,
  `create table if not exists public.leaders (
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
  )`,
  `create table if not exists public.departments (
    id uuid primary key default gen_random_uuid(),
    name text not null unique,
    leader_name text,
    description text,
    rehearsal_schedule text,
    worship_schedule text,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists public.praise_worship_members (
    id uuid primary key default gen_random_uuid(),
    full_name text not null,
    role_instrument text not null,
    voice_section text,
    is_active boolean not null default true,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists public.praise_worship_songs (
    id uuid primary key default gen_random_uuid(),
    title text not null,
    musical_key text,
    tempo text,
    lead_minister text,
    scheduled_date date,
    notes text,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists public.events (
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
    status text not null default 'upcoming',
    created_by uuid,
    created_at timestamptz not null default now()
  )`,
  `create index if not exists idx_events_date on public.events(event_date desc)`,
  `create table if not exists public.attendance_records (
    id uuid primary key default gen_random_uuid(),
    participant_name text not null,
    participant_name_normalized text generated always as (lower(trim(participant_name))) stored,
    church_name text not null,
    church_location text,
    phone_number text,
    event_id uuid references public.events(id) on delete set null,
    meeting_title text not null,
    attendance_date date not null,
    status text not null default 'Present',
    category text not null default 'Member',
    remarks text,
    recorded_by uuid,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (participant_name_normalized, meeting_title, attendance_date)
  )`,
  `create index if not exists idx_attendance_date on public.attendance_records(attendance_date desc)`,
  `create or replace view public.public_attendance_view as
    select id, participant_name, church_name, church_location, event_id, meeting_title, attendance_date, status, category
    from public.attendance_records`,
  `create table if not exists public.projects (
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
    status text not null default 'active',
    created_at timestamptz not null default now()
  )`,
  `create table if not exists public.financial_collections (
    id uuid primary key default gen_random_uuid(),
    collection_date date not null,
    category text not null,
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
  )`,
  `create table if not exists public.financial_expenditures (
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
  )`,
  `create table if not exists public.mpesa_transactions (
    id uuid primary key default gen_random_uuid(),
    merchant_request_id text,
    checkout_request_id text unique,
    category text not null,
    payment_channel text not null,
    amount_kes numeric(14,2) not null,
    phone_number text not null,
    project_id uuid references public.projects(id) on delete set null,
    event_id uuid references public.events(id) on delete set null,
    status text not null default 'pending',
    mpesa_receipt_number text,
    result_desc text,
    treasurer_verified boolean not null default false,
    verified_by uuid,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`,
  `create table if not exists public.ministry_impact (
    id uuid primary key default gen_random_uuid(),
    event_id uuid references public.events(id) on delete set null,
    record_type text not null,
    record_date date not null,
    location text not null,
    count integer not null default 1 check (count >= 0),
    minister_responsible text,
    follow_up_progress text,
    private_notes text,
    approved_for_aggregate boolean not null default true,
    created_by uuid,
    created_at timestamptz not null default now()
  )`,
  `alter table public.ministry_impact add column if not exists created_by uuid`,
  `create table if not exists public.sermons (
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
  )`,
  `alter table public.sermons add column if not exists created_by uuid`,
  `create table if not exists public.media_albums (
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
  )`,
  `alter table public.media_albums add column if not exists is_published boolean not null default false`,
  `alter table public.media_albums add column if not exists event_name text`,
  `alter table public.media_albums add column if not exists visibility text not null default 'unpublished'`,
  `alter table public.media_albums add column if not exists allow_share boolean not null default true`,
  `alter table public.media_albums add column if not exists allow_download boolean not null default true`,
  `create table if not exists public.media_gallery (
    id uuid primary key default gen_random_uuid(),
    album_id uuid references public.media_albums(id) on delete set null,
    title text not null,
    category text not null,
    media_type text not null default 'image',
    media_url text not null,
    platform text,
    caption text,
    media_date date not null default current_date,
    is_published boolean not null default false,
    created_by uuid,
    created_at timestamptz not null default now()
  )`,
  `alter table public.media_gallery add column if not exists created_by uuid`,
  `alter table public.media_gallery add column if not exists album_id uuid references public.media_albums(id) on delete set null`,
  `alter table public.media_gallery add column if not exists is_published boolean not null default false`,
  `alter table public.media_gallery add column if not exists allow_download boolean not null default true`,
  `alter table public.media_gallery add column if not exists visibility text not null default 'published'`,
  `alter table public.media_gallery add column if not exists thumbnail_url text`,
  `alter table public.media_gallery add column if not exists cloudinary_public_id text`,
  `alter table public.media_gallery add column if not exists processing_status text not null default 'ready'`,
  `alter table public.media_gallery add column if not exists compression_summary text`,
  `alter table public.media_gallery add column if not exists duration_seconds numeric(10,2)`,
  `alter table public.media_gallery add column if not exists width integer`,
  `alter table public.media_gallery add column if not exists height integer`,
  `alter table public.media_gallery add column if not exists file_bytes bigint`,
  `alter table public.media_gallery add column if not exists format text`,
  `alter table public.media_gallery add column if not exists video_variants jsonb not null default '{}'::jsonb`,
  `alter table public.events add column if not exists end_date date`,
  `alter table public.organization_settings add column if not exists app_config jsonb default '{}'::jsonb`,
  `create table if not exists public.ctgm_documents (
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
    visibility text not null default 'leaders_only',
    uploaded_by uuid,
    uploader_name text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`,
  `alter table public.updates add column if not exists media_mode text not null default 'text'`,
  `alter table public.updates add column if not exists photos jsonb not null default '[]'::jsonb`,
  `alter table public.updates add column if not exists video_url text`,
  `alter table public.updates add column if not exists thumbnail_url text`,
  `alter table public.updates add column if not exists bible_reference text`,
  `alter table public.updates add column if not exists allow_comments boolean not null default true`,
  `alter table public.updates add column if not exists share_count integer not null default 0`,
  `alter table public.updates add column if not exists custom_slug text`,
  `alter table public.notifications add column if not exists thumbnail_url text`,
  `alter table public.notifications add column if not exists source_table text`,
  `alter table public.notifications add column if not exists source_id text`,
  `alter table public.notifications add column if not exists cta_label text`,
  `alter table public.notifications add column if not exists is_important boolean not null default false`,
  `create table if not exists public.notification_reads (
    user_id uuid not null references public.user_profiles(id) on delete cascade,
    notification_id uuid not null references public.notifications(id) on delete cascade,
    read_at timestamptz not null default now(),
    primary key (user_id, notification_id)
  )`,
  `alter table public.media_gallery add column if not exists allow_share boolean not null default true`,
  `alter table public.media_gallery add column if not exists custom_slug text`,
  `alter table public.media_albums add column if not exists custom_slug text`,
  `alter table public.sermons add column if not exists custom_slug text`,
  `alter table public.sermons add column if not exists visibility text not null default 'published'`,
  `create unique index if not exists idx_media_gallery_custom_slug on public.media_gallery (lower(custom_slug)) where custom_slug is not null and btrim(custom_slug) <> ''`,
  `create unique index if not exists idx_media_albums_custom_slug on public.media_albums (lower(custom_slug)) where custom_slug is not null and btrim(custom_slug) <> ''`,
  `create unique index if not exists idx_sermons_custom_slug on public.sermons (lower(custom_slug)) where custom_slug is not null and btrim(custom_slug) <> ''`,
  `create table if not exists public.media_slug_history (
    id uuid primary key default gen_random_uuid(),
    entity_type text not null check (entity_type in ('video', 'photo', 'album', 'sermon')),
    entity_id uuid not null,
    old_slug text not null,
    created_at timestamptz not null default now()
  )`,
  `create index if not exists idx_media_slug_history_lookup on public.media_slug_history (entity_type, lower(old_slug))`,
  `alter table public.user_profiles add column if not exists session_version integer not null default 1`,
  `alter table public.user_profiles add column if not exists account_status text not null default 'active'`,
  `alter table public.user_profiles add column if not exists phone_number text`,
  `alter table public.user_profiles add column if not exists auth_provider text not null default 'email'`,
  `alter table public.user_profiles add column if not exists email_verified boolean not null default false`,
  `create table if not exists public.password_reset_tokens (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.user_profiles(id) on delete cascade,
    token_hash text not null unique,
    expires_at timestamptz not null,
    used_at timestamptz,
    requested_ip text,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists public.connected_accounts (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.user_profiles(id) on delete cascade,
    provider text not null check (provider in ('google', 'github', 'facebook', 'apple', 'microsoft', 'email')),
    provider_account_id text not null,
    provider_email text,
    provider_email_verified boolean not null default false,
    linked_at timestamptz not null default now(),
    unique (provider, provider_account_id)
  )`,
  `create table if not exists public.leadership_minutes (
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
  )`,
  `create table if not exists public.updates (
    id uuid primary key default gen_random_uuid(),
    title text not null,
    category text not null,
    body text not null,
    status text not null default 'published',
    publish_at timestamptz not null default now(),
    author_name text,
    created_by uuid,
    created_at timestamptz not null default now()
  )`,
  `alter table public.updates add column if not exists created_by uuid`,
  `create table if not exists public.prayer_requests (
    id uuid primary key default gen_random_uuid(),
    submitter_name text,
    category text not null,
    request_text text not null,
    request_date date not null default current_date,
    is_public_approved boolean not null default false,
    status text not null default 'received',
    created_at timestamptz not null default now()
  )`,
  `create table if not exists public.comments (
    id uuid primary key default gen_random_uuid(),
    target_type text not null,
    target_id text not null,
    parent_id uuid references public.comments(id) on delete cascade,
    author_name text not null,
    body text not null,
    status text not null default 'pending',
    created_at timestamptz not null default now()
  )`,
  `create table if not exists public.user_notes (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null,
    title text not null,
    scripture_reference text,
    category text not null default 'Bible Study',
    content text not null,
    is_shared boolean not null default false,
    updated_at timestamptz not null default now(),
    created_at timestamptz not null default now()
  )`,
  `create table if not exists public.contact_messages (
    id uuid primary key default gen_random_uuid(),
    sender_name text not null,
    sender_email text,
    subject text,
    message text not null,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists public.push_subscriptions (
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
  )`,
  `create table if not exists public.notifications (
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
  )`,
  `create unique index if not exists idx_notifications_dedupe_key on public.notifications (dedupe_key) where dedupe_key is not null`,
  `insert into public.leaders (full_name, official_position, hierarchy_rank, department, biography, responsibilities, approved_public_contact)
   select v.full_name, v.official_position, v.hierarchy_rank, v.department, v.biography, v.responsibilities, v.approved_public_contact
   from (values
     ('Ap. Fred Nyongesa', 'Director & Arch Founder', 1, 'Executive & Missions', 'Arch Founder of Christ Testament Global Mission (started April 2022). Official contact: 0742834902 / frednyongesa26@gmail.com.', 'Arch Founder and overall Director of Christ Testament Global Mission.', '0742834902 · frednyongesa26@gmail.com'),
     ('Daniel Wanzala', 'Chairman', 2, 'Executive Governance', null, 'Chairing leadership meetings and coordinating ministry governance.', null),
     ('Robert Olalie', 'Assistant Chairman', 3, 'Executive Governance', null, 'Assisting the Chairman in ministry administration and coordination.', null),
     ('Getrude Ong''weni', 'Chairlady', 4, 'Executive & Fellowship', null, 'Leading fellowship coordination and women ministry leadership.', null),
     ('Polyne Nekesa', 'Assistant Chairlady', 5, 'Executive & Fellowship', null, 'Supporting fellowship leadership and outreach care.', null),
     ('Mercy Makokha', 'Secretary', 6, 'Secretariat', null, 'Maintaining official ministry records, minutes, and correspondence.', null),
     ('Gracia Bandi', 'Assistant Secretary', 7, 'Secretariat', null, 'Assisting with ministry documentation and attendance registers.', null),
     ('Joy Kweyu', 'Treasurer', 8, 'Finance & Stewardship', null, 'Custodian of ministry collections, expenditure accountability, and stewardship.', null),
     ('Roy Kipyegon', 'Assistant Treasurer', 9, 'Finance & Stewardship', null, 'Assisting the Treasurer in financial verification and reporting.', null),
     ('Brian Nerima', 'Organizing Secretary', 10, 'Events & Coordination', null, 'Planning and organizing crusades, conferences, and ministry gatherings.', null),
     ('Vivian Pamba', 'Assistant Organizing Secretary', 11, 'Events & Coordination', null, 'Supporting event logistics and program scheduling.', null),
     ('Gloria Bandi', 'Mission Coordinator', 12, 'Missions & Evangelism', null, 'Coordinating evangelistic outreaches and mission deployments.', null),
     ('Paul Mwakha', 'Assistant Mission Coordinator', 13, 'Missions & Evangelism', null, 'Supporting field evangelism and follow-up of new converts.', null),
     ('Jack Otieno', 'Praise & Worship Coordinator', 14, 'Praise and Worship', null, 'Leading the Praise and Worship department and worship teams.', null),
     ('Prudence Shalom', 'Assistant Praise & Worship', 15, 'Praise and Worship', null, 'Assisting worship coordination and choir preparation.', null),
     ('Janes Mng''oni', 'Intercessor', 16, 'Prayer & Intercession', null, 'Leading the intercessory prayer pillar and prayer watches.', null),
     ('Lois Masitsa', 'Assistant Intercessor', 17, 'Prayer & Intercession', null, 'Supporting intercessory prayer meetings and prayer care.', null),
     ('Rashid Jomo', 'Instrumentalist', 18, 'Praise and Worship', null, 'Serving on worship instruments and musical accompaniment.', null),
     ('Euphemia Pamba', 'Hospitality', 19, 'Hospitality & Care', null, 'Leading hospitality, welcoming visitors, and Love & Care ministry.', null),
     ('Ivon Inyangala', 'Usher', 20, 'Ushering & Protocol', null, 'Coordinating order, welcoming congregation, and service protocol.', null),
     ('Savior Ogara', 'Assistant Usher', 21, 'Ushering & Protocol', null, 'Assisting ushering team during fellowships and crusades.', null),
     ('Silvanus Owino', 'Media Lead', 22, 'Media & Communications', null, 'Overseeing ministry photography, broadcasts, and online platforms.', null),
     ('Caleb Owino', 'Assistant Media', 23, 'Media & Communications', null, 'Assisting media production, livestreams, and digital outreach.', null),
     ('Sabastian Musumba', 'Welfare', 24, 'Welfare & Compassion', null, 'Coordinating benevolence, Love & Care, and member welfare support.', null)
   ) as v(full_name, official_position, hierarchy_rank, department, biography, responsibilities, approved_public_contact)
   where not exists (select 1 from public.leaders)`,
  `alter table public.organization_settings add column if not exists section_visibility jsonb not null default '{"scriptures":"published","events":"published","projects":"published","sermons":"published","media":"published","updates":"published","impact":"published","leaders":"published","giving":"published"}'::jsonb`,
  `alter table public.scriptures add column if not exists prayer_title text`,
  `alter table public.scriptures add column if not exists prayer_points jsonb not null default '[]'::jsonb`,
  `alter table public.scriptures add column if not exists prayer_text text`,
  `alter table public.scriptures add column if not exists contributor_name text`,
  `alter table public.scriptures add column if not exists visibility text not null default 'published'`,
  `alter table public.events add column if not exists visibility text not null default 'published'`,
  `alter table public.sermons add column if not exists visibility text not null default 'published'`,
  `alter table public.projects add column if not exists visibility text not null default 'published'`,
  `alter table public.ministry_impact add column if not exists title text`,
  `alter table public.ministry_impact add column if not exists description text`,
  `alter table public.ministry_impact add column if not exists category text not null default 'Outreach & Salvation'`,
  `alter table public.ministry_impact add column if not exists photos jsonb not null default '[]'::jsonb`,
  `alter table public.ministry_impact add column if not exists visibility text not null default 'published'`,
  `alter table public.ministry_impact drop constraint if exists ministry_impact_record_type_check`,
  `alter table public.ministry_impact add constraint ministry_impact_record_type_check check (record_type in ('salvation', 'baptism', 'outreach', 'welfare', 'testimony'))`,
];

export async function ensureDbSchema(): Promise<void> {
  if (!isDatabaseConfigured()) return;
  if (!globalThis.__ctgmSchemaReady) {
    globalThis.__ctgmSchemaReady = (async () => {
      const pool = getPool();
      const check = await pool.query<{ exists: boolean }>(
        `select (
          exists(select 1 from information_schema.columns where table_schema = 'public' and table_name = 'media_gallery' and column_name = 'is_published')
          and exists(select 1 from information_schema.columns where table_schema = 'public' and table_name = 'media_gallery' and column_name = 'allow_download')
          and exists(select 1 from information_schema.columns where table_schema = 'public' and table_name = 'media_gallery' and column_name = 'allow_share')
          and exists(select 1 from information_schema.columns where table_schema = 'public' and table_name = 'media_gallery' and column_name = 'custom_slug')
          and exists(select 1 from information_schema.columns where table_schema = 'public' and table_name = 'events' and column_name = 'end_date')
          and exists(select 1 from information_schema.tables where table_schema = 'public' and table_name = 'notification_reads')
          and exists(select 1 from information_schema.tables where table_schema = 'public' and table_name = 'ctgm_documents')
          and exists(select 1 from information_schema.columns where table_schema = 'public' and table_name = 'updates' and column_name = 'video_url')
          and exists(select 1 from information_schema.columns where table_schema = 'public' and table_name = 'user_profiles' and column_name = 'session_version')
          and exists(select 1 from information_schema.tables where table_schema = 'public' and table_name = 'media_slug_history')
          and exists(select 1 from information_schema.tables where table_schema = 'public' and table_name = 'password_reset_tokens')
          and exists(select 1 from information_schema.tables where table_schema = 'public' and table_name = 'connected_accounts')
          and exists(select 1 from information_schema.columns where table_schema = 'public' and table_name = 'media_gallery' and column_name = 'video_variants')
          and exists(select 1 from information_schema.columns where table_schema = 'public' and table_name = 'media_albums' and column_name = 'is_published')
          and exists(select 1 from information_schema.columns where table_schema = 'public' and table_name = 'media_albums' and column_name = 'visibility')
          and exists(select 1 from information_schema.columns where table_schema = 'public' and table_name = 'media_albums' and column_name = 'allow_download')
          and exists(select 1 from information_schema.columns where table_schema = 'public' and table_name = 'user_profiles' and column_name = 'last_login_at')
          and exists(select 1 from information_schema.columns where table_schema = 'public' and table_name = 'security_settings' and column_name = 'vapid_public_key')
          and exists(select 1 from information_schema.columns where table_schema = 'public' and table_name = 'organization_settings' and column_name = 'section_visibility')
          and exists(select 1 from information_schema.columns where table_schema = 'public' and table_name = 'scriptures' and column_name = 'prayer_text')
          and exists(select 1 from information_schema.columns where table_schema = 'public' and table_name = 'ministry_impact' and column_name = 'visibility')
          and exists(select 1 from information_schema.tables where table_schema = 'public' and table_name = 'leadership_minutes')
          and exists(select 1 from information_schema.tables where table_schema = 'public' and table_name = 'push_subscriptions')
          and exists(select 1 from information_schema.tables where table_schema = 'public' and table_name = 'notifications')
          and exists(select 1 from public.role_permissions where role = 'manager')
          and exists(select 1 from public.role_permissions where role = 'administrator' and permissions ? 'impact.manage' and permissions ? 'mpesa.manage')
          and exists(select 1 from public.leaders)
        ) as exists`
      );
      if (check.rows[0]?.exists) return;

      for (const stmt of BOOTSTRAP_STATEMENTS) {
        await pool.query(stmt);
      }
    })().catch((err) => {
      globalThis.__ctgmSchemaReady = undefined;
      throw err;
    });
  }
  await globalThis.__ctgmSchemaReady;
}

export async function dbQuery<T extends Record<string, unknown> = Record<string, unknown>>(
  text: string,
  params: unknown[] = []
): Promise<T[]> {
  await ensureDbSchema();
  const pool = getPool();
  const res = await pool.query<T>(text, params);
  return res.rows;
}

export async function dbQueryOne<T extends Record<string, unknown> = Record<string, unknown>>(
  text: string,
  params: unknown[] = []
): Promise<T | null> {
  const rows = await dbQuery<T>(text, params);
  return rows[0] || null;
}
