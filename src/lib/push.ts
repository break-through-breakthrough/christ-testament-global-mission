import { generateVAPIDKeys, sendNotification, setVapidDetails } from 'web-push';
import bcrypt from 'bcryptjs';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from './db';
import { DEFAULT_NOTIFICATION_PREFERENCES, type NotificationCategory } from './types';

export interface VapidKeyPair {
  publicKey: string;
  privateKey: string;
  subject: string;
}

const VALID_CATEGORIES = new Set<NotificationCategory>([
  'messages',
  'announcements',
  'devotions',
  'sermons',
  'events',
  'prayer_reminders',
  'leadership_notices',
  'role_change',
]);

export function sanitizeCategory(input: unknown): NotificationCategory {
  const val = String(input || 'announcements') as NotificationCategory;
  return VALID_CATEGORIES.has(val) ? val : 'announcements';
}

export async function getOrCreateVapidKeys(): Promise<VapidKeyPair | null> {
  const envPub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const envPriv = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || 'mailto:frednyongesa26@gmail.com';

  if (envPub && envPriv) {
    return { publicKey: envPub, privateKey: envPriv, subject };
  }

  if (!isDatabaseConfigured()) {
    return null;
  }

  const row = await dbQueryOne<{
    vapid_public_key: string | null;
    vapid_private_key: string | null;
    leadership_code_hash: string | null;
  }>(`select vapid_public_key, vapid_private_key, leadership_code_hash from public.security_settings where id = 1`);

  if (row?.vapid_public_key && row?.vapid_private_key) {
    return {
      publicKey: row.vapid_public_key,
      privateKey: row.vapid_private_key,
      subject,
    };
  }

  const generated = generateVAPIDKeys();
  const codeHash =
    row?.leadership_code_hash ||
    (await bcrypt.hash(process.env.INITIAL_LEADERSHIP_AUTH_CODE || 'CTGM-LEAD-2026', 12));

  await dbQuery(
    `insert into public.security_settings (id, leadership_code_hash, vapid_public_key, vapid_private_key, updated_at)
     values (1, $1, $2, $3, now())
     on conflict (id) do update set
       vapid_public_key = coalesce(public.security_settings.vapid_public_key, excluded.vapid_public_key),
       vapid_private_key = coalesce(public.security_settings.vapid_private_key, excluded.vapid_private_key),
       updated_at = now()`,
    [codeHash, generated.publicKey, generated.privateKey]
  );

  const verified = await dbQueryOne<{ vapid_public_key: string | null; vapid_private_key: string | null }>(
    `select vapid_public_key, vapid_private_key from public.security_settings where id = 1`
  );

  return {
    publicKey: verified?.vapid_public_key || generated.publicKey,
    privateKey: verified?.vapid_private_key || generated.privateKey,
    subject,
  };
}

export async function sendMinistryNotification(params: {
  title: string;
  body: string;
  category: NotificationCategory;
  targetUrl?: string;
  audience?: 'all' | 'members' | 'leaders' | 'individual';
  recipientUserId?: string | null;
  senderId?: string | null;
  senderName?: string | null;
  dedupeKey?: string | null;
  thumbnailUrl?: string | null;
}): Promise<{ ok: boolean; notificationId?: string; deliveredCount: number; skippedDuplicate?: boolean }> {
  if (!isDatabaseConfigured()) {
    return { ok: false, deliveredCount: 0 };
  }

  const category = sanitizeCategory(params.category);
  const audience = params.audience || (params.recipientUserId ? 'individual' : 'all');
  const targetUrl = params.targetUrl && params.targetUrl.startsWith('/') ? params.targetUrl : '/';
  const dedupeKey = params.dedupeKey ? params.dedupeKey.trim() : null;

  if (dedupeKey) {
    const existing = await dbQueryOne<{ id: string }>(
      `select id from public.notifications where dedupe_key = $1 limit 1`,
      [dedupeKey]
    );
    if (existing) {
      return { ok: true, notificationId: existing.id, deliveredCount: 0, skippedDuplicate: true };
    }
  }

  const inserted = await dbQueryOne<{ id: string }>(
    `insert into public.notifications
       (title, body, category, target_url, audience, recipient_user_id, sender_id, sender_name, dedupe_key, thumbnail_url)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     on conflict (dedupe_key) where dedupe_key is not null do nothing
     returning id`,
    [
      params.title.trim().slice(0, 140),
      params.body.trim().slice(0, 600),
      category,
      targetUrl,
      audience,
      params.recipientUserId || null,
      params.senderId || null,
      params.senderName || 'CTGM Ministry',
      dedupeKey,
      params.thumbnailUrl || null,
    ]
  );

  if (!inserted) {
    return { ok: true, deliveredCount: 0, skippedDuplicate: true };
  }

  const vapid = await getOrCreateVapidKeys().catch(() => null);
  if (!vapid) {
    return { ok: true, notificationId: inserted.id, deliveredCount: 0 };
  }

  const subRows = await dbQuery<{
    id: string;
    endpoint: string;
    p256dh: string;
    auth: string;
    preferences: Record<string, boolean> | null;
    notifications_enabled: boolean | null;
    user_preferences: Record<string, boolean> | null;
    role: string | null;
    user_id: string | null;
  }>(
    `select ps.id, ps.endpoint, ps.p256dh, ps.auth, ps.preferences, ps.user_id,
            up.notifications_enabled, up.notification_preferences as user_preferences, up.role
     from public.push_subscriptions ps
     left join public.user_profiles up on up.id = ps.user_id
     where ps.is_active = true
       and ($1 <> 'individual' or ps.user_id = $2)
       and ($1 <> 'members' or ps.user_id is not null)
       and ($1 <> 'leaders' or up.role in ('super_administrator','administrator','general_secretary','treasurer','pastor_minister','department_leader','authorized_editor'))`,
    [audience, params.recipientUserId || null]
  );

  const eligibleSubs = subRows.filter((sub) => {
    if (sub.notifications_enabled === false) return false;
    if (category === 'role_change') return true;
    const subPref = sub.preferences?.[category];
    const userPref = sub.user_preferences?.[category];
    const defaultVal = DEFAULT_NOTIFICATION_PREFERENCES[category] ?? true;
    return (subPref ?? userPref ?? defaultVal) !== false;
  });

  if (eligibleSubs.length === 0) {
    return { ok: true, notificationId: inserted.id, deliveredCount: 0 };
  }

  setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

  const payload = JSON.stringify({
    id: inserted.id,
    title: params.title.trim().slice(0, 140),
    body: params.body.trim().slice(0, 600),
    category,
    url: targetUrl,
    tag: dedupeKey || `ctgm-${inserted.id}`,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
  });

  let deliveredCount = 0;
  const staleIds: string[] = [];

  await Promise.allSettled(
    eligibleSubs.map(async (sub) => {
      try {
        await sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          payload
        );
        deliveredCount += 1;
      } catch (err: unknown) {
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          staleIds.push(sub.id);
        }
      }
    })
  );

  if (staleIds.length > 0) {
    await dbQuery(`update public.push_subscriptions set is_active = false where id = any($1::uuid[])`, [staleIds]);
  }

  await dbQuery(`update public.notifications set delivered_count = $1 where id = $2`, [
    deliveredCount,
    inserted.id,
  ]);

  return { ok: true, notificationId: inserted.id, deliveredCount };
}
