'use client';

import React, { useEffect, useState } from 'react';
import { Upload, Trash2, RotateCcw } from 'lucide-react';
import { usePortal } from '@/components/PortalContext';
import { PasswordInput } from '@/components/PasswordInput';
import { MinistryLogo } from '@/components/MinistryLogo';
import { DEFAULT_ORGANIZATION_PLACEHOLDER } from '@/lib/defaults';
import { hasPermission } from '@/lib/permissions';
import { uploadFileToMediaStorage } from '@/lib/upload-client';
import { DocumentAttachmentsPanel } from './DocumentAttachmentsPanel';
import type { OrganizationSettings, ThemeConfig } from '@/lib/types';

export function StudioOrgAndSecurity({
  section,
  onSaved,
}: {
  section: 'org' | 'theme' | 'security';
  onSaved: (msg: string) => void;
}) {
  const { organization, user, refresh, applyThemePreview } = usePortal();
  const [orgForm, setOrgForm] = useState<OrganizationSettings>(organization);
  const [themeForm, setThemeForm] = useState<ThemeConfig>(organization.theme_config);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  useEffect(() => {
    setOrgForm(organization);
    setThemeForm(organization.theme_config);
  }, [organization]);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newCode, setNewCode] = useState('');
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [secError, setSecError] = useState('');

  const uploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingLogo(true);
    try {
      const res = await uploadFileToMediaStorage(file, 'logos');
      if (res.ok) {
        setOrgForm((prev) => ({ ...prev, logo_url: res.url }));
        onSaved('Logo uploaded to Cloudinary. Click Save Organization Settings to publish.');
      } else {
        onSaved(`Error: ${res.error}`);
      }
    } finally {
      setUploadingLogo(false);
    }
  };

  const saveOrganization = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/resource', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        table: 'organization_settings',
        id: 1,
        payload: {
          name: orgForm.name,
          short_name: orgForm.short_name,
          motto: orgForm.motto,
          vision: orgForm.vision,
          mission: orgForm.mission,
          core_values: orgForm.core_values,
          ministry_history: orgForm.ministry_history,
          about_text: orgForm.about_text,
          statement_of_faith: orgForm.statement_of_faith,
          objectives: orgForm.objectives,
          logo_url: orgForm.logo_url,
          logo_width_px: Number(orgForm.logo_width_px || 44),
          official_email: orgForm.official_email,
          official_contact_phone: orgForm.official_contact_phone,
          physical_location: orgForm.physical_location,
          social_links: orgForm.social_links,
          app_config: orgForm.app_config || {},
        },
      }),
    });
    const data = await res.json();
    if (res.ok) {
      await refresh();
      onSaved('Organization identity, logo, contact, and social links saved.');
    } else {
      onSaved(`Error: ${data.error || 'Save failed.'}`);
    }
  };

  const saveTheme = async (cfg: ThemeConfig) => {
    const res = await fetch('/api/admin/resource', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        table: 'organization_settings',
        id: 1,
        payload: { theme_config: cfg },
      }),
    });
    const data = await res.json();
    if (res.ok) {
      await refresh();
      onSaved('Website theme updated globally across all pages.');
    } else {
      onSaved(`Error: ${data.error || 'Theme update failed.'}`);
    }
  };

  const changeSecurityCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecError('');
    const res = await fetch('/api/admin/security', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword, newCode }),
    });
    const data = await res.json();
    if (!res.ok) {
      setSecError(data.error || 'Unable to update Leadership Authorization Code.');
    } else {
      setCurrentPassword('');
      setNewCode('');
      onSaved('Leadership Authorization Code updated and logged in audit trail.');
    }
  };

  if (section === 'org') {
    return (
      <div className="space-y-6">
      <form onSubmit={saveOrganization} className="ctgm-surface border rounded p-6 space-y-6">
        <h2 className="font-serif-editorial text-2xl font-semibold">
          Organization Branding, Logo, Vision, Contact & Social Platforms
        </h2>

        {/* Dedicated Logo Upload, Resize & Remove */}
        <div className="ctgm-surface-alt border rounded p-4 flex flex-col sm:flex-row sm:items-center gap-4">
          <MinistryLogo logoUrl={orgForm.logo_url} name={orgForm.name} widthPx={orgForm.logo_width_px} />
          <div className="space-y-2 flex-1 text-xs">
            <div className="font-semibold">Official Ministry Logo</div>
            <div className="flex flex-wrap gap-2 items-center">
              <label className="px-3 py-1.5 rounded ctgm-btn-primary font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> {uploadingLogo ? 'Uploading Logo...' : 'Upload / Replace Logo'}
                <input type="file" accept="image/*" onChange={uploadLogo} className="hidden" />
              </label>
              {orgForm.logo_url && (
                <button
                  type="button"
                  onClick={() => setOrgForm({ ...orgForm, logo_url: null })}
                  className="px-3 py-1.5 rounded border border-red-300 text-red-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove Logo
                </button>
              )}
              <label className="inline-flex items-center gap-2 ml-auto">
                <span>Logo Size ({orgForm.logo_width_px}px):</span>
                <input
                  type="range"
                  min={28}
                  max={84}
                  value={orgForm.logo_width_px}
                  onChange={(e) => setOrgForm({ ...orgForm, logo_width_px: Number(e.target.value) })}
                />
              </label>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-medium mb-1">Organization Name</label>
            <input type="text" value={orgForm.name} onChange={(e) => setOrgForm({ ...orgForm, name: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          </div>
          <div>
            <label className="block font-medium mb-1">Short Name / Acronym</label>
            <input type="text" value={orgForm.short_name} onChange={(e) => setOrgForm({ ...orgForm, short_name: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          </div>
          <div className="md:col-span-2">
            <label className="block font-medium mb-1">Motto</label>
            <input type="text" value={orgForm.motto} onChange={(e) => setOrgForm({ ...orgForm, motto: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          </div>
          <div>
            <label className="block font-medium mb-1">Vision</label>
            <textarea rows={3} value={orgForm.vision} onChange={(e) => setOrgForm({ ...orgForm, vision: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          </div>
          <div>
            <label className="block font-medium mb-1">Mission</label>
            <textarea rows={3} value={orgForm.mission} onChange={(e) => setOrgForm({ ...orgForm, mission: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          </div>
          <div>
            <label className="block font-medium mb-1">About the Organization</label>
            <textarea rows={3} value={orgForm.about_text} onChange={(e) => setOrgForm({ ...orgForm, about_text: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          </div>
          <div>
            <label className="block font-medium mb-1">Ministry History</label>
            <textarea rows={3} value={orgForm.ministry_history} onChange={(e) => setOrgForm({ ...orgForm, ministry_history: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          </div>
          <div>
            <label className="block font-medium mb-1">Statement of Faith</label>
            <textarea rows={3} value={orgForm.statement_of_faith} onChange={(e) => setOrgForm({ ...orgForm, statement_of_faith: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          </div>
          <div>
            <label className="block font-medium mb-1">Core Values (one per line)</label>
            <textarea
              rows={3}
              value={(orgForm.core_values || []).join('\n')}
              onChange={(e) => setOrgForm({ ...orgForm, core_values: e.target.value.split('\n').filter(Boolean) })}
              className="w-full px-3 py-2 rounded border ctgm-surface"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block font-medium mb-1">Ministry Objectives (one per line)</label>
            <textarea
              rows={2}
              value={(orgForm.objectives || []).join('\n')}
              onChange={(e) => setOrgForm({ ...orgForm, objectives: e.target.value.split('\n').filter(Boolean) })}
              className="w-full px-3 py-2 rounded border ctgm-surface"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs pt-2 border-t" style={{ borderColor: 'var(--ctgm-border)' }}>
          <div>
            <label className="block font-medium mb-1">Official Contact Phone (Public Info Only)</label>
            <input type="text" value={orgForm.official_contact_phone} onChange={(e) => setOrgForm({ ...orgForm, official_contact_phone: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface font-mono-data" />
          </div>
          <div>
            <label className="block font-medium mb-1">Official Email</label>
            <input type="email" value={orgForm.official_email} onChange={(e) => setOrgForm({ ...orgForm, official_email: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          </div>
          <div>
            <label className="block font-medium mb-1">Physical Location</label>
            <input type="text" value={orgForm.physical_location} onChange={(e) => setOrgForm({ ...orgForm, physical_location: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block font-medium mb-1">Official YouTube Channel URL</label>
            <input type="url" value={orgForm.social_links.youtube} onChange={(e) => setOrgForm({ ...orgForm, social_links: { ...orgForm.social_links, youtube: e.target.value } })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          </div>
          <div>
            <label className="block font-medium mb-1">Official Facebook Page URL</label>
            <input type="url" value={orgForm.social_links.facebook} onChange={(e) => setOrgForm({ ...orgForm, social_links: { ...orgForm.social_links, facebook: e.target.value } })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          </div>
          <div>
            <label className="block font-medium mb-1">Official WhatsApp Channel URL</label>
            <input type="url" value={orgForm.social_links.whatsapp_channel} onChange={(e) => setOrgForm({ ...orgForm, social_links: { ...orgForm.social_links, whatsapp_channel: e.target.value } })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          </div>
        </div>

        <div className="pt-4 border-t space-y-3 text-xs" style={{ borderColor: 'var(--ctgm-border)' }}>
          <div className="font-semibold text-sm">Mobile App Name &amp; Installation Links</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Official App Name</label>
              <input
                type="text"
                value={orgForm.app_config?.app_name ?? 'Christ Testament Global Mission App'}
                onChange={(e) =>
                  setOrgForm({
                    ...orgForm,
                    app_config: { ...(orgForm.app_config || {}), app_name: e.target.value },
                  })
                }
                className="w-full px-3 py-2 rounded border ctgm-surface"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Android App Download Link (APK / Store)</label>
              <input
                type="url"
                value={
                  orgForm.app_config?.android_app_url ??
                  'https://drive.google.com/file/d/1UDBJTr0KzxK5VBpxb1TZZi3F4EqIRQSF/view?usp=drivesdk'
                }
                onChange={(e) =>
                  setOrgForm({
                    ...orgForm,
                    app_config: { ...(orgForm.app_config || {}), android_app_url: e.target.value },
                  })
                }
                className="w-full px-3 py-2 rounded border ctgm-surface font-mono-data"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">iOS App Store / TestFlight Link (optional)</label>
              <input
                type="url"
                placeholder="https://apps.apple.com/..."
                value={orgForm.app_config?.ios_app_url ?? ''}
                onChange={(e) =>
                  setOrgForm({
                    ...orgForm,
                    app_config: { ...(orgForm.app_config || {}), ios_app_url: e.target.value },
                  })
                }
                className="w-full px-3 py-2 rounded border ctgm-surface font-mono-data"
              />
            </div>
            <label className="flex items-center gap-2 self-end pb-2 cursor-pointer">
              <input
                type="checkbox"
                checked={orgForm.app_config?.website_fallback_enabled !== false}
                onChange={(e) =>
                  setOrgForm({
                    ...orgForm,
                    app_config: { ...(orgForm.app_config || {}), website_fallback_enabled: e.target.checked },
                  })
                }
              />
              <span>Allow &ldquo;Continue on Website&rdquo; fallback</span>
            </label>
          </div>
        </div>

        <button type="submit" className="px-5 py-2.5 rounded ctgm-btn-primary text-xs font-semibold uppercase tracking-wider cursor-pointer">
          Save Organization Settings
        </button>
      </form>

      <DocumentAttachmentsPanel
        section="organization"
        heading="Organization Constitution, Policies & Official Documents"
        subtitle="Upload CTGM constitution, policies, guidelines, and official organization documents."
        onSaved={onSaved}
      />
      <DocumentAttachmentsPanel
        section="departments"
        heading="Departmental Reports, Plans & Documents"
        subtitle="Upload departmental plans, schedules, and ministry reports."
        onSaved={onSaved}
      />
      </div>
    );
  }

  if (section === 'theme') {
    const presets: Array<{ name: string; cfg: ThemeConfig }> = [
      {
        name: 'Sanctuary Stone & Gold (Light)',
        cfg: DEFAULT_ORGANIZATION_PLACEHOLDER.theme_config,
      },
      {
        name: 'Evening Vigil (Dark)',
        cfg: {
          mode: 'dark',
          primary: '#C6A464',
          secondary: '#C6A464',
          accent: '#9E7D3F',
          background: '#0F141C',
          surface: '#171E29',
          text: '#F3F4F6',
          navigation: '#0A0E14',
          buttons: '#8B6F3E',
          footer: '#080B10',
          font_scale: 'standard',
        },
      },
      {
        name: 'Deep Navy & Ivory',
        cfg: {
          mode: 'light',
          primary: '#162447',
          secondary: '#1F4068',
          accent: '#9A7B3E',
          background: '#F8F9FA',
          surface: '#FFFFFF',
          text: '#111827',
          navigation: '#162447',
          buttons: '#162447',
          footer: '#0F172A',
          font_scale: 'standard',
        },
      },
      {
        name: 'Forest Olive & Parchment',
        cfg: {
          mode: 'light',
          primary: '#1E3A2F',
          secondary: '#8C6D32',
          accent: '#1E3A2F',
          background: '#F6F7F4',
          surface: '#FFFFFF',
          text: '#18221D',
          navigation: '#162B22',
          buttons: '#1E3A2F',
          footer: '#102019',
          font_scale: 'standard',
        },
      },
    ];

    const updateColor = (field: keyof ThemeConfig, value: string) => {
      const next = { ...themeForm, [field]: value } as ThemeConfig;
      setThemeForm(next);
      applyThemePreview(next);
    };

    return (
      <div className="ctgm-surface border rounded p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif-editorial text-2xl font-semibold">Website Theme Studio</h2>
            <p className="text-xs ctgm-muted">Preview changes live and save to apply consistently across the entire website.</p>
          </div>
          <button
            type="button"
            onClick={() => {
              const def = DEFAULT_ORGANIZATION_PLACEHOLDER.theme_config;
              setThemeForm(def);
              applyThemePreview(def);
              saveTheme(def);
            }}
            className="px-3 py-1.5 rounded border ctgm-surface text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <button
              key={p.name}
              type="button"
              onClick={() => {
                setThemeForm(p.cfg);
                applyThemePreview(p.cfg);
              }}
              className="px-3 py-2 rounded border ctgm-surface-alt text-xs font-semibold cursor-pointer"
            >
              {p.name}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
          {(
            [
              ['primary', 'Primary'],
              ['secondary', 'Secondary'],
              ['accent', 'Accent'],
              ['background', 'Background'],
              ['surface', 'Cards / Surface'],
              ['text', 'Body Text'],
              ['navigation', 'Navigation Bar'],
              ['buttons', 'Buttons'],
              ['footer', 'Footer'],
            ] as Array<[keyof ThemeConfig, string]>
          ).map(([key, label]) => (
            <label key={key} className="ctgm-surface-alt border rounded p-3 flex items-center justify-between gap-2 cursor-pointer">
              <div>
                <div className="font-semibold">{label}</div>
                <div className="font-mono-data text-[11px] ctgm-muted">{String(themeForm[key])}</div>
              </div>
              <input
                type="color"
                value={String(themeForm[key])}
                onChange={(e) => updateColor(key, e.target.value)}
                className="w-8 h-8 border-0 bg-transparent cursor-pointer"
              />
            </label>
          ))}
        </div>

        <div className="flex flex-wrap gap-3 items-center text-xs">
          <span className="font-semibold">Display Mode:</span>
          <button
            type="button"
            onClick={() => updateColor('mode', 'light')}
            className={`px-3 py-1.5 rounded border cursor-pointer ${themeForm.mode === 'light' ? 'ctgm-btn-primary border-transparent' : 'ctgm-surface'}`}
          >
            Light Mode
          </button>
          <button
            type="button"
            onClick={() => updateColor('mode', 'dark')}
            className={`px-3 py-1.5 rounded border cursor-pointer ${themeForm.mode === 'dark' ? 'ctgm-btn-primary border-transparent' : 'ctgm-surface'}`}
          >
            Dark Mode
          </button>
        </div>

        <button
          type="button"
          onClick={() => saveTheme(themeForm)}
          className="px-5 py-2.5 rounded ctgm-btn-primary text-xs font-semibold uppercase tracking-wider cursor-pointer"
        >
          Save Theme Settings
        </button>
      </div>
    );
  }

  // Changeable Leadership Authorization Code & Manager Portal Quick PIN
  if (!hasPermission(user, 'security.manage')) {
    return (
      <div className="ctgm-surface border rounded p-6 text-xs ctgm-muted">
        Only Super Administrators and Administrators can update the Leadership Authorization Code and Manager Quick PIN.
      </div>
    );
  }

  const isQuickPinSession = user?.id === 'manager-quick-pin';

  const changeQuickPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecError('');
    const res = await fetch('/api/admin/security', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'change_pin',
        currentPassword: isQuickPinSession ? undefined : currentPassword,
        currentPin: isQuickPinSession ? currentPin : undefined,
        newPin,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setSecError(data.error || 'Unable to update Manager Quick PIN.');
    } else {
      setCurrentPin('');
      setNewPin('');
      onSaved('Manager Portal Quick PIN updated securely.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <form onSubmit={changeQuickPin} className="ctgm-surface border rounded p-6 space-y-4">
        <h2 className="font-serif-editorial text-2xl font-semibold">Manager Portal Quick PIN</h2>
        <p className="text-xs ctgm-muted">
          Quick numeric PIN (4–10 digits) used to unlock the Manager Portal. Stored hashed on the server and never exposed publicly.
        </p>
        {secError && <div className="p-3 rounded border border-red-300 bg-red-50 text-red-800 text-xs">{secError}</div>}
        {isQuickPinSession ? (
          <PasswordInput
            id="sec-current-pin"
            label="Current Manager Quick PIN"
            toggleLabel="current Manager Quick PIN"
            inputMode="numeric"
            required
            value={currentPin}
            onChange={(e) => setCurrentPin(e.target.value)}
            className="w-full px-3 py-2 rounded border ctgm-surface text-sm font-mono-data"
          />
        ) : (
          <PasswordInput
            id="sec-admin-password-pin"
            label="Your Administrator Password"
            toggleLabel="administrator password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full px-3 py-2 rounded border ctgm-surface text-sm"
          />
        )}
        <PasswordInput
          id="sec-new-pin"
          label="New Manager Quick PIN (4–10 digits)"
          toggleLabel="new Manager Quick PIN"
          inputMode="numeric"
          required
          pattern="\d{4,10}"
          value={newPin}
          onChange={(e) => setNewPin(e.target.value)}
          placeholder="Digits only (4–10)"
          className="w-full px-3 py-2 rounded border ctgm-surface text-sm font-mono-data"
        />
        <button type="submit" className="px-5 py-2.5 rounded ctgm-btn-accent text-xs font-semibold uppercase tracking-wider cursor-pointer">
          Update Quick PIN
        </button>
      </form>

      <form onSubmit={changeSecurityCode} className="ctgm-surface border rounded p-6 space-y-4">
        <h2 className="font-serif-editorial text-2xl font-semibold">Leadership Authorization Code</h2>
        <p className="text-xs ctgm-muted">
          Required when registering new Leadership Staff accounts. Stored as a cryptographic hash in Neon PostgreSQL and logged in audit history.
        </p>
        <PasswordInput
          id="sec-admin-password-code"
          label="Your Current Administrator Password"
          toggleLabel="current administrator password"
          required
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          className="w-full px-3 py-2 rounded border ctgm-surface text-sm"
        />
        <PasswordInput
          id="sec-new-auth-code"
          label="New Leadership Authorization Code (min 8 characters)"
          toggleLabel="new Leadership Authorization Code"
          required
          minLength={8}
          value={newCode}
          onChange={(e) => setNewCode(e.target.value)}
          className="w-full px-3 py-2 rounded border ctgm-surface text-sm font-mono-data"
        />
        <button type="submit" className="px-5 py-2.5 rounded ctgm-btn-primary text-xs font-semibold uppercase tracking-wider cursor-pointer">
          Update Authorization Code
        </button>
      </form>
    </div>
  );
}
