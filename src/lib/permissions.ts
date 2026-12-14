import type { RoleName, UserProfile } from './types';

export const OFFICIAL_MANAGER_EMAIL = 'christtestamentglobalmission@gmail.com';

export const ROLE_LABELS: Record<RoleName, string> = {
  super_administrator: 'Super Administrator',
  administrator: 'Administrator',
  manager: 'Manager (Portal Coordinator)',
  general_secretary: 'General Secretary',
  treasurer: 'Treasurer',
  pastor_minister: 'Pastor / Minister',
  department_leader: 'Department Leader',
  authorized_editor: 'Assigned Section Leader',
  viewer: 'Ordinary Member (Viewer)',
};

export const LEADERSHIP_ROLES: RoleName[] = [
  'super_administrator',
  'administrator',
  'manager',
  'general_secretary',
  'treasurer',
  'pastor_minister',
  'department_leader',
  'authorized_editor',
];

export const SECTION_RESPONSIBILITIES: Array<{
  key: string;
  label: string;
  description: string;
  permissions: string[];
}> = [
  {
    key: 'membership',
    label: 'Registration & Membership Management',
    description: 'View registered members, search member lists, and manage access assignments.',
    permissions: ['users.manage'],
  },
  {
    key: 'attendance',
    label: 'Attendance Management',
    description: 'Record daily attendance, filter by mission, view phone contacts, and import Excel sheets.',
    permissions: ['attendance.manage', 'attendance.view_phones'],
  },
  {
    key: 'minutes',
    label: "Leaders' Minutes & Records",
    description: 'Write, edit, and view confidential leadership meeting minutes and action points.',
    permissions: ['minutes.manage'],
  },
  {
    key: 'finance',
    label: 'Financial Management',
    description: 'Record ministry collections, expenditures, and export financial reports.',
    permissions: ['finance.manage', 'reports.export'],
  },
  {
    key: 'mpesa',
    label: 'M-Pesa Management',
    description: 'Configure Till/Paybill instructions and verify M-Pesa giving transactions.',
    permissions: ['mpesa.manage', 'projects.finance'],
  },
  {
    key: 'projects',
    label: 'Projects Management',
    description: 'Add and update ministry projects, locations, objectives, photos, and project visibility.',
    permissions: ['projects.manage'],
  },
  {
    key: 'media',
    label: 'Sermons & Media Management',
    description: 'Create photo albums, bulk upload Cloudinary photos, publish sermons, and set cover thumbnails.',
    permissions: ['sermons.manage', 'media.manage'],
  },
  {
    key: 'scriptures',
    label: 'Daily Scripture & Prayer Management',
    description: 'Manage daily verses, editable prayers, prayer points, schedules, and prayer requests.',
    permissions: ['scriptures.manage', 'prayers.view'],
  },
  {
    key: 'events',
    label: 'Events & Announcements',
    description: 'Create ministry events, posters, announcements, notifications, and moderate comments.',
    permissions: ['events.manage', 'updates.manage', 'comments.moderate'],
  },
  {
    key: 'content',
    label: 'Website Content & Section Publishing',
    description: 'Manage organization identity, leadership directory, theme studio, and publish/hide website sections.',
    permissions: ['org.manage', 'theme.manage', 'leaders.manage', 'sections.publish'],
  },
  {
    key: 'impact',
    label: 'Impact Records Management',
    description: 'Record souls saved, water baptisms, ministry impact stories, photos, and impact visibility.',
    permissions: ['impact.manage'],
  },
];

export const DEFAULT_ROLE_PERMISSIONS: Record<RoleName, string[]> = {
  super_administrator: ['*'],
  administrator: [
    'org.manage',
    'sections.publish',
    'events.manage',
    'attendance.manage',
    'attendance.view_phones',
    'scriptures.manage',
    'leaders.manage',
    'projects.manage',
    'projects.finance',
    'finance.manage',
    'mpesa.manage',
    'impact.manage',
    'minutes.manage',
    'sermons.manage',
    'media.manage',
    'updates.manage',
    'comments.moderate',
    'prayers.view',
    'reports.export',
    'theme.manage',
    'users.manage',
    'security.manage',
    'records.rectify',
  ],
  manager: [
    'org.manage',
    'sections.publish',
    'events.manage',
    'attendance.manage',
    'attendance.view_phones',
    'scriptures.manage',
    'leaders.manage',
    'projects.manage',
    'projects.finance',
    'finance.manage',
    'mpesa.manage',
    'impact.manage',
    'minutes.manage',
    'sermons.manage',
    'media.manage',
    'updates.manage',
    'comments.moderate',
    'prayers.view',
    'reports.export',
    'theme.manage',
    'users.manage',
    'records.rectify',
  ],
  general_secretary: [
    'events.manage',
    'attendance.manage',
    'attendance.view_phones',
    'updates.manage',
    'leaders.manage',
    'minutes.manage',
    'reports.export',
    'comments.moderate',
  ],
  treasurer: ['finance.manage', 'mpesa.manage', 'projects.finance', 'minutes.manage', 'reports.export'],
  pastor_minister: ['scriptures.manage', 'sermons.manage', 'prayers.view', 'impact.manage', 'minutes.manage', 'updates.manage'],
  department_leader: ['media.manage', 'minutes.manage', 'events.manage'],
  // Scoped Assigned Section Leader: grants ONLY the specific custom_permissions assigned by the Manager!
  authorized_editor: ['public.view', 'notes.own'],
  viewer: ['public.view', 'notes.own'],
};

export function isLeadershipRole(role?: RoleName | string | null): boolean {
  if (!role) return false;
  return LEADERSHIP_ROLES.includes(role as RoleName);
}

export function canAccessStudio(profile: UserProfile | null | undefined): boolean {
  if (!profile || !profile.is_active) return false;
  if (isTemporaryRoleExpired(profile)) {
    const prev = profile.previous_role || 'viewer';
    const prevCustom = profile.previous_custom_permissions || [];
    return (
      isLeadershipRole(prev) ||
      prevCustom.some((p) => p !== 'public.view' && p !== 'notes.own')
    );
  }
  return (
    isLeadershipRole(profile.role) ||
    (profile.custom_permissions || []).some((p) => p !== 'public.view' && p !== 'notes.own')
  );
}

export function isAdminRole(role?: RoleName | string | null): boolean {
  return role === 'super_administrator' || role === 'administrator';
}

export function isManagerOrAdminRole(role?: RoleName | string | null): boolean {
  return role === 'super_administrator' || role === 'administrator' || role === 'manager';
}

export function isFinanceOfficer(
  roleOrProfile?: RoleName | UserProfile | string | null
): boolean {
  if (!roleOrProfile) return false;
  if (typeof roleOrProfile === 'string') {
    return (
      roleOrProfile === 'super_administrator' ||
      roleOrProfile === 'administrator' ||
      roleOrProfile === 'manager' ||
      roleOrProfile === 'treasurer'
    );
  }
  return (
    hasPermission(roleOrProfile, 'finance.manage') ||
    hasPermission(roleOrProfile, 'mpesa.manage') ||
    hasPermission(roleOrProfile, 'projects.finance')
  );
}

export function hasTemporaryRole(profile: UserProfile | null | undefined): boolean {
  return Boolean(profile?.role_temp_expires_at);
}

export function isTemporaryRoleExpired(profile: UserProfile | null | undefined): boolean {
  if (!profile?.role_temp_expires_at) return false;
  const ts = new Date(profile.role_temp_expires_at).getTime();
  return Number.isFinite(ts) && ts <= Date.now();
}

export function canRectifyExisting(profile: UserProfile | null | undefined): boolean {
  if (!profile || !profile.is_active) return false;
  const expired = isTemporaryRoleExpired(profile);
  const effectiveRole: RoleName = expired ? profile.previous_role || 'viewer' : profile.role;
  const effectiveCustom = expired
    ? profile.previous_custom_permissions || []
    : profile.custom_permissions || [];

  if (
    effectiveRole === 'super_administrator' ||
    effectiveRole === 'administrator' ||
    effectiveRole === 'manager' ||
    effectiveRole === 'general_secretary' ||
    effectiveRole === 'treasurer' ||
    effectiveRole === 'pastor_minister' ||
    effectiveRole === 'department_leader'
  ) {
    return true;
  }

  return (
    effectiveCustom.includes('records.rectify') ||
    effectiveCustom.some((p) => p !== 'public.view' && p !== 'notes.own')
  );
}

export function hasPermission(profile: UserProfile | null | undefined, permission: string): boolean {
  if (!profile || !profile.is_active) return false;
  const effectiveRole: RoleName = isTemporaryRoleExpired(profile)
    ? profile.previous_role || 'viewer'
    : profile.role;
  const effectiveCustom = isTemporaryRoleExpired(profile)
    ? profile.previous_custom_permissions || []
    : profile.custom_permissions || [];
  const rolePerms = DEFAULT_ROLE_PERMISSIONS[effectiveRole] || [];
  const all = new Set([...rolePerms, ...effectiveCustom]);
  return all.has('*') || all.has(permission);
}
