'use client';

import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, Save } from 'lucide-react';
import { usePortal } from '@/components/PortalContext';
import { DEFAULT_ORGANIZATION_PLACEHOLDER } from '@/lib/defaults';
import { hasPermission } from '@/lib/permissions';
import type { SectionVisibilityConfig, SectionVisibilityStatus } from '@/lib/types';

const SECTION_LIST: Array<{
  key: keyof SectionVisibilityConfig;
  label: string;
  description: string;
}> = [
  { key: 'scriptures', label: 'Daily Scriptures & Prayers', description: 'Daily verses, reflections, and accompanied prayers on the Home & Scriptures pages.' },
  { key: 'events', label: 'Events & Conferences', description: 'Upcoming ministry events, posters, schedules, and meetings.' },
  { key: 'projects', label: 'Ministry Projects', description: 'Public missions/building projects (finances always remain Leaders Only).' },
  { key: 'sermons', label: 'Sermons & Bible Teachings', description: 'Archived sermons, speaker teachings, and study notes.' },
  { key: 'media', label: 'Media Gallery & Photo Albums', description: 'Published ministry photo albums and video channels.' },
  { key: 'updates', label: 'Updates & Announcements', description: 'Official ministry announcements and notices.' },
  { key: 'impact', label: 'Ministry Impact Records', description: 'Approved outreach summaries, souls saved, baptisms, and photographs.' },
  { key: 'leaders', label: 'Leadership Directory', description: 'Ministry leadership hierarchy displayed on public pages.' },
  { key: 'giving', label: 'Giving & M-Pesa Instructions', description: 'Public giving page showing Paybill / Till support methods.' },
];

const VISIBILITY_OPTIONS: Array<{ value: SectionVisibilityStatus; label: string }> = [
  { value: 'published', label: 'Published (Visible to Everyone)' },
  { value: 'members_only', label: 'Members Only (Signed-In Accounts)' },
  { value: 'leaders_only', label: 'Leaders Only (Authorized Leaders)' },
  { value: 'unpublished', label: 'Unpublished (Hidden Everywhere Publicly; Editable in Studio)' },
];

export function StudioSectionVisibility({ onSaved }: { onSaved: (msg: string) => void }) {
  const { organization, user, refresh } = usePortal();
  const [visibility, setVisibility] = useState<SectionVisibilityConfig>(
    (organization.section_visibility as SectionVisibilityConfig) ||
      (DEFAULT_ORGANIZATION_PLACEHOLDER.section_visibility as SectionVisibilityConfig)
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setVisibility({
      ...(DEFAULT_ORGANIZATION_PLACEHOLDER.section_visibility as SectionVisibilityConfig),
      ...(organization.section_visibility || {}),
    });
  }, [organization.section_visibility]);

  if (!hasPermission(user, 'sections.publish') && !hasPermission(user, 'org.manage')) {
    return (
      <div className="ctgm-surface border rounded p-6 text-xs ctgm-muted">
        Section publishing controls are restricted to the Manager and authorized Website Content leaders.
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/admin/resource', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          table: 'organization_settings',
          id: 1,
          payload: { section_visibility: visibility },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update section visibility.');
      await refresh();
      onSaved('Website section publishing visibility updated and enforced on the server.');
    } catch (err) {
      onSaved(`Error: ${err instanceof Error ? err.message : 'Save failed.'}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="ctgm-surface border rounded p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-serif-editorial text-2xl font-semibold">Publish or Hide Website Sections</h2>
          <p className="text-xs ctgm-muted mt-1">
            Control which public sections appear to visitors, signed-in members, or leaders only. Hiding a section
            enforces API filtering without deleting any records — everything remains editable inside Studio.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 rounded ctgm-btn-primary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Publishing Rules'}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        {SECTION_LIST.map((sec) => {
          const val = visibility[sec.key] || 'published';
          return (
            <div key={sec.key} className="ctgm-surface-alt border rounded p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sm">{sec.label}</span>
                <span
                  className={`px-2 py-0.5 rounded border text-[10px] font-semibold inline-flex items-center gap-1 ${
                    val === 'published'
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                      : val === 'unpublished'
                      ? 'border-red-300 bg-red-50 text-red-900'
                      : 'border-amber-300 bg-amber-50 text-amber-900'
                  }`}
                >
                  {val === 'published' ? (
                    <Eye className="w-3 h-3" />
                  ) : val === 'unpublished' ? (
                    <EyeOff className="w-3 h-3" />
                  ) : (
                    <Lock className="w-3 h-3" />
                  )}
                  {val.replace('_', ' ')}
                </span>
              </div>
              <p className="ctgm-muted text-[11px]">{sec.description}</p>
              <select
                value={val}
                onChange={(e) =>
                  setVisibility((prev) => ({
                    ...prev,
                    [sec.key]: e.target.value as SectionVisibilityStatus,
                  }))
                }
                className="w-full px-3 py-2 rounded border ctgm-surface text-xs font-medium"
              >
                {VISIBILITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          );
        })}
      </div>
    </form>
  );
}
