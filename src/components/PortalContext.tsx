'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { DEFAULT_ORGANIZATION_PLACEHOLDER } from '@/lib/defaults';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import type {
  AttendanceRecord,
  CommentItem,
  EventItem,
  LeaderItem,
  MediaGalleryItem,
  MinistryImpactRecord,
  OrganizationSettings,
  PrayerRequestItem,
  ProjectItem,
  ScriptureItem,
  SermonItem,
  ThemeConfig,
  UpdatePost,
  UserNoteItem,
  UserProfile,
} from '@/lib/types';

export interface PortalState {
  loading: boolean;
  supabaseConfigured: boolean;
  user: UserProfile | null;
  organization: OrganizationSettings;
  scriptures: ScriptureItem[];
  events: EventItem[];
  leaders: LeaderItem[];
  departments: Array<{
    id: string;
    name: string;
    leader_name?: string | null;
    description?: string | null;
    rehearsal_schedule?: string | null;
    worship_schedule?: string | null;
  }>;
  worshipMembers: Array<{ id: string; full_name: string; role_instrument: string; voice_section?: string | null }>;
  worshipSongs: Array<{ id: string; title: string; musical_key?: string | null; tempo?: string | null; lead_minister?: string | null; scheduled_date?: string | null; notes?: string | null }>;
  projects: ProjectItem[];
  sermons: SermonItem[];
  media: MediaGalleryItem[];
  updates: UpdatePost[];
  prayerRequests: PrayerRequestItem[];
  comments: CommentItem[];
  attendance: AttendanceRecord[];
  impactSummary: {
    soulsSaved: number;
    baptisms: number;
    totalAttendance: number;
    records: MinistryImpactRecord[];
  };
  notes: UserNoteItem[];
  refresh: () => Promise<void>;
  applyThemePreview: (theme: ThemeConfig) => void;
  signOut: () => Promise<void>;
}

const PortalContext = createContext<PortalState | null>(null);

export function applyThemeCss(theme: ThemeConfig) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const isDark = theme.mode === 'dark';

  root.style.setProperty('--ctgm-primary', theme.primary || '#1E293B');
  root.style.setProperty('--ctgm-secondary', theme.secondary || '#8B6F3E');
  root.style.setProperty('--ctgm-accent', theme.accent || '#8B6F3E');
  root.style.setProperty('--ctgm-bg', isDark && theme.background === '#FAF9F6' ? '#0F141C' : theme.background || '#FAF9F6');
  root.style.setProperty('--ctgm-surface', isDark && theme.surface === '#FFFFFF' ? '#171E29' : theme.surface || '#FFFFFF');
  root.style.setProperty('--ctgm-surface-alt', isDark ? '#1F2937' : '#F3F1EC');
  root.style.setProperty('--ctgm-text', isDark && theme.text === '#18181B' ? '#F3F4F6' : theme.text || '#18181B');
  root.style.setProperty('--ctgm-muted', isDark ? '#9CA3AF' : '#52525B');
  root.style.setProperty('--ctgm-border', isDark ? '#2B3547' : '#E4E0D8');
  root.style.setProperty('--ctgm-nav', theme.navigation || '#161E2E');
  root.style.setProperty('--ctgm-buttons', theme.buttons || '#1E293B');
  root.style.setProperty('--ctgm-footer', theme.footer || '#111827');
}

export function PortalProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [supabaseConfigured, setSupabaseConfigured] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [organization, setOrganization] = useState<OrganizationSettings>(DEFAULT_ORGANIZATION_PLACEHOLDER);
  const [scriptures, setScriptures] = useState<ScriptureItem[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [leaders, setLeaders] = useState<LeaderItem[]>([]);
  const [departments, setDepartments] = useState<PortalState['departments']>([]);
  const [worshipMembers, setWorshipMembers] = useState<PortalState['worshipMembers']>([]);
  const [worshipSongs, setWorshipSongs] = useState<PortalState['worshipSongs']>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [sermons, setSermons] = useState<SermonItem[]>([]);
  const [media, setMedia] = useState<MediaGalleryItem[]>([]);
  const [updates, setUpdates] = useState<UpdatePost[]>([]);
  const [prayerRequests, setPrayerRequests] = useState<PrayerRequestItem[]>([]);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [impactSummary, setImpactSummary] = useState<PortalState['impactSummary']>({
    soulsSaved: 0,
    baptisms: 0,
    totalAttendance: 0,
    records: [],
  });
  const [notes, setNotes] = useState<UserNoteItem[]>([]);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/public/data', { cache: 'no-store' });
      const data = await res.json();
      setSupabaseConfigured(Boolean(data.supabaseConfigured));
      setUser(data.user || null);
      if (data.organization) {
        setOrganization(data.organization);
        applyThemeCss(data.organization.theme_config);
      }
      setScriptures(data.scriptures || []);
      setEvents(data.events || []);
      setLeaders(data.leaders || []);
      setDepartments(data.departments || []);
      setWorshipMembers(data.worshipMembers || []);
      setWorshipSongs(data.worshipSongs || []);
      setProjects(data.projects || []);
      setSermons(data.sermons || []);
      setMedia(data.media || []);
      setUpdates(data.updates || []);
      setPrayerRequests(data.prayerRequests || []);
      setComments(data.comments || []);
      setAttendance(data.attendance || []);
      if (data.impactSummary) setImpactSummary(data.impactSummary);

      if (data.user) {
        const notesRes = await fetch('/api/public/engage', { cache: 'no-store' });
        const notesData = await notesRes.json();
        setNotes(notesData.notes || []);
      } else {
        setNotes([]);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const signOut = async () => {
    await fetch('/api/auth/quick-pin', { method: 'DELETE' }).catch(() => {});
    if (isSupabaseConfigured()) {
      const supabase = createClient();
      await supabase.auth.signOut();
    }
    await refresh();
  };

  return (
    <PortalContext.Provider
      value={{
        loading,
        supabaseConfigured,
        user,
        organization,
        scriptures,
        events,
        leaders,
        departments,
        worshipMembers,
        worshipSongs,
        projects,
        sermons,
        media,
        updates,
        prayerRequests,
        comments,
        attendance,
        impactSummary,
        notes,
        refresh,
        applyThemePreview: applyThemeCss,
        signOut,
      }}
    >
      {children}
    </PortalContext.Provider>
  );
}

export function usePortal() {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error('usePortal must be used inside PortalProvider');
  return ctx;
}
