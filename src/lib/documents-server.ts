import { hasPermission, isLeadershipRole } from './permissions';
import type { DocumentSection, UserProfile } from './types';

export const DOCUMENT_SECTION_LABELS: Record<DocumentSection, string> = {
  finance: 'Finance Reports & Supporting Documents',
  events: 'Events (Budgets, Programmes, Invitations & Reports)',
  projects: 'Projects (Proposals, Plans, Budgets & Progress Reports)',
  attendance: 'Attendance Sheets & Supporting Records',
  departments: 'Departmental Reports & Plans',
  leaders: 'Leadership (Appointment Letters & Role Documents)',
  sermons: 'Sermons (Notes, Study Guides & Documents)',
  media: 'Media Supporting Documents',
  impact: 'Souls & Baptisms (Records & Reports)',
  organization: 'Organization (Constitution, Policies & Official Docs)',
  minutes: 'Meeting Minutes & Records',
  administration: 'Administration (Audit & Management Documents)',
};

export const DOCUMENT_SECTION_PERMISSION: Record<DocumentSection, string> = {
  finance: 'finance.manage',
  events: 'events.manage',
  projects: 'projects.manage',
  attendance: 'attendance.manage',
  departments: 'departments.manage',
  leaders: 'leaders.manage',
  sermons: 'sermons.manage',
  media: 'media.manage',
  impact: 'impact.manage',
  organization: 'org.manage',
  minutes: 'minutes.manage',
  administration: 'users.manage',
};

// Sections whose documents are confidential by default and NEVER exposed publicly
export const CONFIDENTIAL_DOCUMENT_SECTIONS = new Set<DocumentSection>([
  'finance',
  'minutes',
  'administration',
  'leaders',
  'attendance',
]);

export function isValidDocumentSection(val: string): val is DocumentSection {
  return val in DOCUMENT_SECTION_PERMISSION;
}

export function canManageDocumentSection(
  user: UserProfile | null | undefined,
  section: DocumentSection
): boolean {
  if (!user) return false;
  if (user.role === 'super_administrator' || user.role === 'administrator') return true;
  if (section === 'finance' && (hasPermission(user, 'finance.manage') || hasPermission(user, 'reports.export'))) {
    return true;
  }
  return hasPermission(user, DOCUMENT_SECTION_PERMISSION[section]);
}

export function canViewDocument(
  user: UserProfile | null | undefined,
  section: DocumentSection,
  visibility: string
): boolean {
  if (canManageDocumentSection(user, section)) return true;
  if (CONFIDENTIAL_DOCUMENT_SECTIONS.has(section)) {
    // Only authorized section personnel or top administrators may view confidential sections
    return false;
  }
  if (visibility === 'published') return true;
  if (visibility === 'members_only') return Boolean(user);
  if (visibility === 'leaders_only') return isLeadershipRole(user?.role);
  return false;
}
