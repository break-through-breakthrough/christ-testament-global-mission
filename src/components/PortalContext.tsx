'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { DEFAULT_ORGANIZATION_PLACEHOLDER } from '@/lib/defaults';
import type {
  AttendanceRecord,
  CommentItem,
  EventItem,
  LeaderItem,
  MediaAlbumItem,
  MediaGalleryItem,
  MemberStats,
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
  dbConfigured: boolean;
  cloudinaryConfigured: boolean;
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
  mediaAlbums: MediaAlbumItem[];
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
  memberStats: MemberStats;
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
  const [dbConfigured, setDbConfigured] = useState(false);
  const [cloudinaryConfigured, setCloudinaryConfigured] = useState(false);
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
  const [mediaAlbums, setMediaAlbums] = useState<MediaAlbumItem[]>([]);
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
  const [memberStats, setMemberStats] = useState<MemberStats>({ totalMembers: 0, loggedInMembers: 0 });
  const [notes, setNotes] = useState<UserNoteItem[]>([]);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/public/data', {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || data.error) {
        return;
      }
      setDbConfigured(Boolean(data.dbConfigured));
      setCloudinaryConfigured(Boolean(data.cloudinaryConfigured));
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
      setMediaAlbums(data.mediaAlbums || []);
      setMedia(data.media || []);
      setUpdates(data.updates || []);
      setPrayerRequests(data.prayerRequests || []);
      setComments(data.comments || []);
      setAttendance(data.attendance || []);
      if (data.impactSummary) setImpactSummary(data.impactSummary);
      if (data.memberStats) setMemberStats(data.memberStats);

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
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    await refresh();
  };

  return (
    <PortalContext.Provider
      value={{
        loading,
        dbConfigured,
        cloudinaryConfigured,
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
        mediaAlbums,
        media,
        updates,
        prayerRequests,
        comments,
        attendance,
        impactSummary,
        memberStats,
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
