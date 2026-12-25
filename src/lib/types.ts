export type RoleName =
  | 'super_administrator'
  | 'administrator'
  | 'manager'
  | 'general_secretary'
  | 'treasurer'
  | 'pastor_minister'
  | 'department_leader'
  | 'authorized_editor'
  | 'viewer';

export type SectionVisibilityStatus = 'published' | 'unpublished' | 'leaders_only' | 'members_only';

export type ItemVisibilityStatus = 'published' | 'leaders_only' | 'unpublished';

export interface SectionVisibilityConfig {
  scriptures: SectionVisibilityStatus;
  events: SectionVisibilityStatus;
  projects: SectionVisibilityStatus;
  sermons: SectionVisibilityStatus;
  media: SectionVisibilityStatus;
  updates: SectionVisibilityStatus;
  impact: SectionVisibilityStatus;
  leaders: SectionVisibilityStatus;
  giving: SectionVisibilityStatus;
}

export type NotificationCategory =
  | 'messages'
  | 'announcements'
  | 'devotions'
  | 'sermons'
  | 'events'
  | 'prayer_reminders'
  | 'leadership_notices'
  | 'role_change';

export interface NotificationPreferences {
  messages: boolean;
  announcements: boolean;
  devotions: boolean;
  sermons: boolean;
  events: boolean;
  prayer_reminders: boolean;
  leadership_notices: boolean;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  messages: true,
  announcements: true,
  devotions: true,
  sermons: true,
  events: true,
  prayer_reminders: true,
  leadership_notices: true,
};

export interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  avatar_url?: string | null;
  role: RoleName;
  department?: string | null;
  position_title?: string | null;
  custom_permissions: string[];
  notifications_enabled: boolean;
  notification_preferences?: Partial<NotificationPreferences> | null;
  is_active: boolean;
  last_login_at?: string | null;
  login_count?: number;
  previous_role?: RoleName | null;
  previous_custom_permissions?: string[] | null;
  role_temp_start_at?: string | null;
  role_temp_expires_at?: string | null;
  neon_auth_user_id?: string | null;
  created_at: string;
}

export interface MemberStats {
  totalMembers: number;
  loggedInMembers: number;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  category: NotificationCategory;
  target_url: string;
  audience: string;
  recipient_user_id?: string | null;
  sender_name?: string | null;
  created_at: string;
}

export interface ThemeConfig {
  mode: 'light' | 'dark';
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  surface: string;
  text: string;
  navigation: string;
  buttons: string;
  footer: string;
  font_scale: 'compact' | 'standard' | 'large';
}

export interface MpesaConfig {
  paybill_number: string;
  paybill_account_label: string;
  till_number: string;
  till_name: string;
  treasurer_name: string;
  treasurer_public_payment_number: string;
  treasurer_number_approved_public: boolean;
  other_methods: string;
}

export interface AppDistributionConfig {
  app_name: string;
  android_app_url: string;
  ios_app_url: string;
  website_fallback_enabled: boolean;
}

export interface OrganizationSettings {
  id: number;
  name: string;
  short_name: string;
  motto: string;
  vision: string;
  mission: string;
  core_values: string[];
  ministry_history: string;
  about_text: string;
  statement_of_faith: string;
  objectives: string[];
  logo_url?: string | null;
  logo_width_px: number;
  official_email: string;
  official_contact_phone: string;
  physical_location: string;
  service_times: Array<{ day: string; time: string }>;
  social_links: {
    youtube: string;
    facebook: string;
    whatsapp_channel: string;
    instagram?: string;
  };
  mpesa_config: MpesaConfig;
  theme_config: ThemeConfig;
  section_visibility?: Partial<SectionVisibilityConfig> | null;
  app_config?: Partial<AppDistributionConfig> | null;
}

export interface ScriptureItem {
  id: string;
  bible_book: string;
  chapter_verse: string;
  scripture_text: string;
  translation: string;
  copyright_notice?: string | null;
  scripture_date: string;
  reflection?: string | null;
  prayer_title?: string | null;
  prayer_points?: string[];
  prayer_text?: string | null;
  contributor_name?: string | null;
  visibility?: ItemVisibilityStatus;
  is_scheduled: boolean;
}

export interface LeaderItem {
  id: string;
  full_name: string;
  official_position: string;
  hierarchy_rank: number;
  department: string;
  photo_url?: string | null;
  biography?: string | null;
  responsibilities?: string | null;
  ministry_experience?: string | null;
  approved_public_contact?: string | null;
  is_active: boolean;
}

export interface EventItem {
  id: string;
  title: string;
  description?: string | null;
  theme?: string | null;
  event_date: string;
  end_date?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  venue: string;
  main_speaker?: string | null;
  participating_ministers: string[];
  poster_url?: string | null;
  poster_position: string;
  additional_photos: string[];
  video_links: Array<{ title: string; platform: string; url: string }>;
  status: 'upcoming' | 'past' | 'cancelled';
  visibility?: ItemVisibilityStatus;
}

export interface AttendanceRecord {
  id: string;
  participant_name: string;
  church_name: string;
  church_location?: string | null;
  phone_number?: string | null; // Stripped on public endpoints
  event_id?: string | null;
  meeting_title: string;
  attendance_date: string;
  status: 'Present' | 'Absent' | 'Excused';
  category: 'Member' | 'Visitor' | 'New Convert' | 'Youth' | 'Child' | 'Minister';
  remarks?: string | null;
}

export interface ProjectItem {
  id: string;
  name: string;
  description?: string | null;
  location?: string | null;
  objectives?: string | null;
  project_leader?: string | null;
  budget_kes: number;
  raised_kes?: number;
  expenditure_kes?: number;
  start_date?: string | null;
  expected_completion_date?: string | null;
  photos: string[];
  videos: string[];
  progress_reports: Array<{ date: string; summary: string }>;
  status: 'planned' | 'active' | 'completed';
  visibility?: ItemVisibilityStatus;
}

export interface FinancialCollection {
  id: string;
  collection_date: string;
  category: string;
  amount_kes: number;
  event_id?: string | null;
  project_id?: string | null;
  payment_method: string;
  reference: string;
  treasurer_responsible?: string | null;
  verified: boolean;
  remarks?: string | null;
}

export interface FinancialExpenditure {
  id: string;
  expenditure_date: string;
  purpose: string;
  amount_kes: number;
  recipient_supplier: string;
  responsible_person: string;
  event_id?: string | null;
  project_id?: string | null;
  receipt_url?: string | null;
  remarks?: string | null;
}

export interface MinistryImpactRecord {
  id: string;
  event_id?: string | null;
  record_type: 'salvation' | 'baptism' | 'outreach' | 'welfare' | 'testimony';
  title?: string | null;
  description?: string | null;
  category?: string | null;
  photos?: string[];
  record_date: string;
  location: string;
  count: number;
  minister_responsible?: string | null;
  follow_up_progress?: string | null;
  private_notes?: string | null;
  approved_for_aggregate: boolean;
  visibility?: ItemVisibilityStatus;
}

export interface SermonItem {
  id: string;
  title: string;
  preacher: string;
  sermon_date: string;
  bible_reference?: string | null;
  description?: string | null;
  youtube_url?: string | null;
  facebook_url?: string | null;
  audio_url?: string | null;
  sermon_notes?: string | null;
  category: string;
  custom_slug?: string | null;
  visibility?: ItemVisibilityStatus;
}

export interface MediaAlbumItem {
  id: string;
  title: string;
  description?: string | null;
  event_name?: string | null;
  custom_slug?: string | null;
  album_date: string;
  category: string;
  cover_url?: string | null;
  is_published: boolean;
  visibility?: MediaVisibilityStatus;
  allow_share?: boolean;
  allow_download?: boolean;
}

export type MediaVisibilityStatus = 'published' | 'members_only' | 'leaders_only' | 'unpublished';

export interface MediaVideoVariants {
  '360p'?: string;
  '480p'?: string;
  '720p'?: string;
  '1080p'?: string;
  compressed?: string;
}

export interface MediaGalleryItem {
  id: string;
  album_id?: string | null;
  title: string;
  category: string;
  media_type: 'image' | 'video';
  media_url: string;
  thumbnail_url?: string | null;
  cloudinary_public_id?: string | null;
  platform?: string | null;
  caption?: string | null;
  media_date: string;
  is_published: boolean;
  custom_slug?: string | null;
  allow_share?: boolean;
  allow_download?: boolean;
  visibility?: MediaVisibilityStatus;
  processing_status?: 'uploading' | 'processing' | 'ready' | 'failed';
  compression_summary?: string | null;
  duration_seconds?: number | null;
  width?: number | null;
  height?: number | null;
  file_bytes?: number | null;
  format?: string | null;
  video_variants?: MediaVideoVariants | null;
}

export interface LeadershipMinuteItem {
  id: string;
  meeting_title: string;
  meeting_date: string;
  venue?: string | null;
  chairperson?: string | null;
  secretary?: string | null;
  attendees?: string | null;
  agenda?: string | null;
  discussions: string;
  resolutions?: string | null;
  action_points?: string | null;
  next_meeting_date?: string | null;
  created_at: string;
  updated_at: string;
}

export interface UpdatePost {
  id: string;
  title: string;
  category: string;
  body: string;
  status: 'draft' | 'scheduled' | 'published' | 'archived';
  publish_at: string;
  author_name?: string | null;
  media_mode?: 'text' | 'photo' | 'video' | 'gallery';
  photos?: string[];
  video_url?: string | null;
  thumbnail_url?: string | null;
  bible_reference?: string | null;
  allow_comments?: boolean;
  share_count?: number;
  custom_slug?: string | null;
}

export type DocumentSection =
  | 'finance'
  | 'events'
  | 'projects'
  | 'attendance'
  | 'departments'
  | 'leaders'
  | 'sermons'
  | 'media'
  | 'impact'
  | 'organization'
  | 'minutes'
  | 'administration';

export interface CtgmDocumentItem {
  id: string;
  section: DocumentSection;
  record_id?: string | null;
  title: string;
  description?: string | null;
  reporting_period?: string | null;
  file_name: string;
  file_ext: string;
  mime_type?: string | null;
  file_bytes?: number | null;
  file_url: string;
  cloudinary_public_id?: string | null;
  resource_type: 'raw' | 'image';
  visibility: MediaVisibilityStatus;
  uploaded_by?: string | null;
  uploader_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PrayerRequestItem {
  id: string;
  submitter_name?: string | null;
  category: string;
  request_text: string;
  request_date: string;
  is_public_approved: boolean;
  status: 'received' | 'praying' | 'answered';
}

export interface CommentItem {
  id: string;
  target_type: 'event' | 'sermon' | 'update' | 'post';
  target_id: string;
  parent_id?: string | null;
  author_name: string;
  body: string;
  status: 'pending' | 'approved' | 'rejected' | 'reported';
  created_at: string;
}

export interface UserNoteItem {
  id: string;
  user_id: string;
  title: string;
  scripture_reference?: string | null;
  category: string;
  content: string;
  is_shared: boolean;
  updated_at: string;
}

export interface AuditLogItem {
  id: string;
  actor_email?: string | null;
  actor_role?: string | null;
  action: string;
  target_table?: string | null;
  target_id?: string | null;
  details: Record<string, unknown>;
  created_at: string;
}
