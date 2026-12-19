import { NextResponse } from 'next/server';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { getActorUuid, getSessionUserProfile, writeAuditLog } from '@/lib/auth-server';
import { hasPermission, isLeadershipRole } from '@/lib/permissions';
import { getOrCreateVapidKeys, sanitizeCategory, sendMinistryNotification } from '@/lib/push';
import { DEFAULT_NOTIFICATION_PREFERENCES, type NotificationPreferences } from '@/lib/types';

function mergePreferences(raw: unknown): NotificationPreferences {
  const input = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    messages: input.messages !== false,
    announcements: input.announcements !== false,
    devotions: input.devotions !== false,
    sermons: input.sermons !== false,
    events: input.events !== false,
    prayer_reminders: input.prayer_reminders !== false,
    leadership_notices: input.leadership_notices !== false,
  };
}

export async function GET(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      vapidPublicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null,
      subscribed: false,
      preferences: DEFAULT_NOTIFICATION_PREFERENCES,
      notifications: [],
      stats: { activeSubscribers: 0, sentCount: 0 },
    });
  }

  try {
    const profile = await getSessionUserProfile();
    const vapid = await getOrCreateVapidKeys().catch(() => null);
    const { searchParams } = new URL(request.url);
    const scope = searchParams.get('scope') || 'member';

    const actorUuid = getActorUuid(profile);
    const isLeader = isLeadershipRole(profile?.role);

    if (scope === 'studio') {
      if (!profile || (!isLeader && !hasPermission(profile, 'updates.manage'))) {
        return NextResponse.json({ error: 'Leadership permissions required.' }, { status: 403 });
      }
      const [recent, subStats] = await Promise.all([
        dbQuery(
          `select id, title, body, category, target_url, audience, recipient_user_id, sender_name, delivered_count, created_at
           from public.notifications
           order by created_at desc
           limit 40`
        ),
        dbQueryOne<{ active_subs: string; member_subs: string; total_sent: string }>(
          `select
             (select count(*)::text from public.push_subscriptions where is_active = true) as active_subs,
             (select count(distinct user_id)::text from public.push_subscriptions where is_active = true and user_id is not null) as member_subs,
             (select count(*)::text from public.notifications) as total_sent`
        ),
      ]);
      return NextResponse.json({
        vapidPublicKey: vapid?.publicKey || null,
        notifications: recent,
        stats: {
          activeSubscribers: Number(subStats?.active_subs || 0),
          memberSubscribers: Number(subStats?.member_subs || 0),
          sentCount: Number(subStats?.total_sent || 0),
        },
      });
    }

    const notifications = profile && actorUuid
      ? await dbQuery<{ id: string; is_read: boolean } & Record<string, unknown>>(
          `select n.id, n.title, n.body, n.category, n.target_url, n.audience,
                  n.recipient_user_id, n.sender_name, n.thumbnail_url, n.cta_label,
                  n.source_table, n.source_id, n.is_important, n.created_at,
                  (nr.notification_id is not null) as is_read
           from public.notifications n
           left join public.notification_reads nr
             on nr.notification_id = n.id and nr.user_id = $2::uuid
           where n.audience = 'all'
              or n.audience = 'members'
              or ($1::boolean and n.audience = 'leaders')
              or (n.audience = 'individual' and n.recipient_user_id = $2::uuid)
           order by n.created_at desc
           limit 60`,
          [isLeader, actorUuid]
        )
      : await dbQuery<{ id: string; is_read?: boolean } & Record<string, unknown>>(
          `select id, title, body, category, target_url, audience, sender_name,
                  thumbnail_url, cta_label, source_table, source_id, is_important, created_at
           from public.notifications
           where audience = 'all'
           order by created_at desc
           limit 40`
        );

    const unreadCount = profile && actorUuid
      ? notifications.filter((n) => !n.is_read).length
      : 0;

    let subCount = 0;
    if (actorUuid) {
      const cnt = await dbQueryOne<{ cnt: string }>(
        `select count(*)::text as cnt from public.push_subscriptions where user_id = $1 and is_active = true`,
        [actorUuid]
      );
      subCount = Number(cnt?.cnt || 0);
    }

    return NextResponse.json({
      vapidPublicKey: vapid?.publicKey || null,
      subscribedDevices: subCount,
      notificationsEnabled: profile?.notifications_enabled ?? true,
      preferences: mergePreferences(profile?.notification_preferences),
      notifications,
      unreadCount,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load notifications.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured.' }, { status: 503 });
  }

  try {
    const body = await request.json();
    const action = String(body.action || '');
    const profile = await getSessionUserProfile();
    const actorUuid = getActorUuid(profile);

    if (action === 'subscribe') {
      const sub = body.subscription || {};
      const endpoint = String(sub.endpoint || '').trim();
      const p256dh = String(sub.keys?.p256dh || '').trim();
      const auth = String(sub.keys?.auth || '').trim();

      if (!endpoint || !p256dh || !auth) {
        return NextResponse.json({ error: 'Invalid push subscription object.' }, { status: 400 });
      }

      const prefs = mergePreferences(body.preferences || profile?.notification_preferences);
      const userAgent = String(request.headers.get('user-agent') || '').slice(0, 240);

      await dbQuery(
        `insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent, preferences, is_active, last_used_at)
         values ($1, $2, $3, $4, $5, $6::jsonb, true, now())
         on conflict (endpoint) do update set
           user_id = coalesce(excluded.user_id, public.push_subscriptions.user_id),
           p256dh = excluded.p256dh,
           auth = excluded.auth,
           user_agent = excluded.user_agent,
           preferences = excluded.preferences,
           is_active = true,
           last_used_at = now()`,
        [actorUuid, endpoint, p256dh, auth, userAgent, JSON.stringify(prefs)]
      );

      if (actorUuid) {
        await dbQuery(
          `update public.user_profiles
           set notifications_enabled = true, notification_preferences = $1::jsonb, updated_at = now()
           where id = $2`,
          [JSON.stringify(prefs), actorUuid]
        );
      }

      return NextResponse.json({ ok: true, message: 'Phone notification alerts enabled.' });
    }

    if (action === 'unsubscribe') {
      const endpoint = String(body.endpoint || '').trim();
      if (endpoint) {
        await dbQuery(`update public.push_subscriptions set is_active = false where endpoint = $1`, [endpoint]);
      } else if (actorUuid) {
        await dbQuery(`update public.push_subscriptions set is_active = false where user_id = $1`, [actorUuid]);
      }
      if (actorUuid) {
        await dbQuery(
          `update public.user_profiles set notifications_enabled = false, updated_at = now() where id = $1`,
          [actorUuid]
        );
      }
      return NextResponse.json({ ok: true, message: 'Notifications paused on this device.' });
    }

    if (action === 'preferences') {
      if (!profile || !actorUuid) {
        return NextResponse.json({ error: 'Please sign in to save notification preferences.' }, { status: 401 });
      }
      const prefs = mergePreferences(body.preferences);
      const enabled = body.notificationsEnabled !== false;

      await dbQuery(
        `update public.user_profiles
         set notifications_enabled = $1, notification_preferences = $2::jsonb, updated_at = now()
         where id = $3`,
        [enabled, JSON.stringify(prefs), actorUuid]
      );
      await dbQuery(
        `update public.push_subscriptions
         set preferences = $1::jsonb, is_active = $2, last_used_at = now()
         where user_id = $3`,
        [JSON.stringify(prefs), enabled, actorUuid]
      );

      return NextResponse.json({ ok: true, preferences: prefs, notificationsEnabled: enabled });
    }

    if (action === 'mark_read') {
      if (!profile || !actorUuid) {
        return NextResponse.json({ error: 'Please sign in to mark notifications read.' }, { status: 401 });
      }
      const notificationId = String(body.notificationId || '').trim();
      if (!notificationId) {
        return NextResponse.json({ error: 'notificationId is required.' }, { status: 400 });
      }
      await dbQuery(
        `insert into public.notification_reads (user_id, notification_id, read_at)
         values ($1::uuid, $2::uuid, now())
         on conflict (user_id, notification_id) do nothing`,
        [actorUuid, notificationId]
      );
      return NextResponse.json({ ok: true });
    }

    if (action === 'mark_all_read') {
      if (!profile || !actorUuid) {
        return NextResponse.json({ error: 'Please sign in to mark notifications read.' }, { status: 401 });
      }
      const isLeader = isLeadershipRole(profile.role);
      await dbQuery(
        `insert into public.notification_reads (user_id, notification_id, read_at)
         select $1::uuid, n.id, now()
         from public.notifications n
         where n.audience = 'all'
            or n.audience = 'members'
            or ($2::boolean and n.audience = 'leaders')
            or (n.audience = 'individual' and n.recipient_user_id = $1::uuid)
         on conflict (user_id, notification_id) do nothing`,
        [actorUuid, isLeader]
      );
      return NextResponse.json({ ok: true });
    }

    if (action === 'send') {
      if (!profile || (!isLeadershipRole(profile.role) && !hasPermission(profile, 'updates.manage'))) {
        return NextResponse.json(
          { error: 'Only authorized leaders and administrators can send ministry push alerts.' },
          { status: 403 }
        );
      }

      const title = String(body.title || '').trim();
      const message = String(body.body || '').trim();
      if (!title || !message) {
        return NextResponse.json({ error: 'Notification title and message body are required.' }, { status: 400 });
      }

      const category = sanitizeCategory(body.category);
      const targetUrl = String(body.targetUrl || '/').trim() || '/';
      const audienceRaw = String(body.audience || 'all');
      const audience =
        audienceRaw === 'members' || audienceRaw === 'leaders' || audienceRaw === 'individual'
          ? audienceRaw
          : 'all';
      const recipientUserId = body.recipientUserId ? String(body.recipientUserId) : null;
      if (audience === 'individual' && !recipientUserId) {
        return NextResponse.json({ error: 'Select a target member for an individual alert.' }, { status: 400 });
      }

      const result = await sendMinistryNotification({
        title,
        body: message,
        category,
        targetUrl,
        audience,
        recipientUserId,
        senderId: actorUuid,
        senderName: profile.full_name,
        dedupeKey: body.dedupeKey ? String(body.dedupeKey) : null,
      });

      await writeAuditLog({
        actor: profile,
        action: 'PUSH_NOTIFICATION_SENT',
        targetTable: 'notifications',
        targetId: result.notificationId,
        details: { category, audience, deliveredCount: result.deliveredCount, title },
      });

      return NextResponse.json({
        ok: true,
        notificationId: result.notificationId,
        deliveredCount: result.deliveredCount,
        skippedDuplicate: Boolean(result.skippedDuplicate),
      });
    }

    return NextResponse.json({ error: 'Unsupported notification action.' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Notification operation failed.' },
      { status: 500 }
    );
  }
}
