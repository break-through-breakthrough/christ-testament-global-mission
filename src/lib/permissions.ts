import type { RoleName, UserProfile } from './types';

export const ROLE_LABELS: Record<RoleName, string> = {
  super_administrator: 'Super Administrator',
  administrator: 'Administrator',
  general_secretary: 'General Secretary',
  treasurer: 'Treasurer',
  pastor_minister: 'Pastor / Minister',
  department_leader: 'Department Leader',
  authorized_editor: 'Authorized Editor',
  viewer: 'Viewer (Member)',
};

export const LEADERSHIP_ROLES: RoleName[] = [
  'super_administrator',
  'administrator',
  'general_secretary',
  'treasurer',
  'pastor_minister',
  'department_leader',
  'authorized_editor',
];

export const DEFAULT_ROLE_PERMISSIONS: Record<RoleName, string[]> = {
  super_administrator: ['*'],
  administrator: [
    'org.manage',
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
  authorized_editor: ['scriptures.manage', 'events.manage', 'media.manage', 'sermons.manage', 'updates.manage', 'comments.moderate', 'minutes.manage'],
  viewer: ['public.view', 'notes.own'],
};

export function isLeadershipRole(role?: RoleName | string | null): boolean {
  if (!role) return false;
  return LEADERSHIP_ROLES.includes(role as RoleName);
}

export function isAdminRole(role?: RoleName | string | null): boolean {
  return role === 'super_administrator' || role === 'administrator';
}

export function isFinanceOfficer(role?: RoleName | string | null): boolean {
  return role === 'super_administrator' || role === 'administrator' || role === 'treasurer';
}

export function canRectifyExisting(profile: UserProfile | null | undefined): boolean {
  if (!profile || !profile.is_active) return false;
  if (profile.role === 'super_administrator' || profile.role === 'administrator') return true;
  return (profile.custom_permissions || []).includes('records.rectify');
}

export function hasPermission(profile: UserProfile | null | undefined, permission: string): boolean {
  if (!profile || !profile.is_active) return false;
  const rolePerms = DEFAULT_ROLE_PERMISSIONS[profile.role] || [];
  const all = new Set([...rolePerms, ...(profile.custom_permissions || [])]);
  return all.has('*') || all.has(permission);
}
