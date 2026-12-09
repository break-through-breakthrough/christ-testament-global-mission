import { NextResponse } from 'next/server';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { getActorUuid, requirePermission, writeAuditLog } from '@/lib/auth-server';
import { getDarajaDiagnostics } from '@/lib/mpesa';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  if (searchParams.get('diagnostics') === '1') {
    const auth = await requirePermission('mpesa.manage');
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const testOauth = searchParams.get('testOauth') === '1';
    const diagnostics = await getDarajaDiagnostics(testOauth);
    return NextResponse.json({ diagnostics });
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured' }, { status: 503 });
  }
  const checkoutRequestId = searchParams.get('checkoutRequestId');
  if (!checkoutRequestId) {
    return NextResponse.json({ error: 'checkoutRequestId is required.' }, { status: 400 });
  }

  const data = await dbQueryOne(
    `select id, checkout_request_id, status, mpesa_receipt_number, result_desc, amount_kes, category
     from public.mpesa_transactions
     where checkout_request_id = $1
     limit 1`,
    [checkoutRequestId]
  );

  if (!data) {
    return NextResponse.json({ error: 'Transaction not found.' }, { status: 404 });
  }

  return NextResponse.json({ transaction: data });
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured' }, { status: 503 });
  }
  const body = await request.json();
  const receiptCode = String(body.mpesaReceiptNumber || '').trim().toUpperCase();
  const amountKes = Number(body.amountKes);
  const phoneNumber = String(body.phoneNumber || '').trim();
  const category = String(body.category || 'Offerings');
  const paymentChannel = String(body.paymentChannel || 'M-Pesa Paybill');

  if (!receiptCode || receiptCode.length < 6 || !Number.isFinite(amountKes) || amountKes < 10) {
    return NextResponse.json(
      { error: 'Enter a valid M-Pesa transaction code and amount (minimum KES 10).' },
      { status: 400 }
    );
  }

  const data = await dbQueryOne(
    `insert into public.mpesa_transactions
       (checkout_request_id, category, payment_channel, amount_kes, phone_number, project_id, event_id, status, mpesa_receipt_number, result_desc, treasurer_verified)
     values ($1,$2,$3,$4,$5,$6,$7,'pending',$8,'Submitted by contributor; awaiting Treasurer verification.',false)
     returning id, status, mpesa_receipt_number, amount_kes, category`,
    [
      `MANUAL-${receiptCode}-${Date.now()}`,
      category,
      paymentChannel,
      amountKes,
      phoneNumber || 'N/A',
      body.projectId || null,
      body.eventId || null,
      receiptCode,
    ]
  );

  return NextResponse.json({ transaction: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured' }, { status: 503 });
  }
  const auth = await requirePermission('mpesa.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json();
  const txId = String(body.id || '');
  const decision = body.decision as 'confirm' | 'fail';

  if (!txId || (decision !== 'confirm' && decision !== 'fail')) {
    return NextResponse.json({ error: 'Valid transaction id and decision are required.' }, { status: 400 });
  }

  const tx = await dbQueryOne<{
    id: string;
    status: string;
    category: string;
    amount_kes: number;
    event_id: string | null;
    project_id: string | null;
    payment_channel: string;
    mpesa_receipt_number: string | null;
    checkout_request_id: string | null;
  }>(`select * from public.mpesa_transactions where id = $1`, [txId]);

  if (!tx) return NextResponse.json({ error: 'Transaction not found.' }, { status: 404 });

  const actorUuid = getActorUuid(auth.profile);

  if (decision === 'confirm') {
    await dbQuery(
      `update public.mpesa_transactions
       set status = 'confirmed', treasurer_verified = true, verified_by = $1, updated_at = now()
       where id = $2`,
      [actorUuid, txId]
    );

    const ref = tx.mpesa_receipt_number || tx.checkout_request_id || tx.id;
    const existingCollection = await dbQueryOne<{ id: string }>(
      `select id from public.financial_collections where reference = $1 limit 1`,
      [ref]
    );

    if (!existingCollection) {
      const mappedCategory = [
        'Missions',
        'Evangelism',
        'Conferences',
        'Projects',
        'Offerings',
        'Donations',
        'Fundraising',
      ].includes(tx.category)
        ? tx.category
        : 'Other';

      await dbQuery(
        `insert into public.financial_collections
           (collection_date, category, amount_kes, event_id, project_id, payment_method, reference, treasurer_responsible, verified, remarks, created_by)
         values ($1,$2,$3,$4,$5,$6,$7,$8,true,'Verified by Mission Treasurer',$9)`,
        [
          new Date().toISOString().slice(0, 10),
          mappedCategory,
          tx.amount_kes,
          tx.event_id || null,
          tx.project_id || null,
          tx.payment_channel,
          ref,
          auth.profile.full_name,
          actorUuid,
        ]
      );
    }
  } else {
    await dbQuery(
      `update public.mpesa_transactions
       set status = 'failed', treasurer_verified = false, verified_by = $1, updated_at = now()
       where id = $2`,
      [actorUuid, txId]
    );
  }

  await writeAuditLog({
    actor: auth.profile,
    action: `MPESA_TX_${decision.toUpperCase()}`,
    targetTable: 'mpesa_transactions',
    targetId: txId,
    details: { receipt: tx.mpesa_receipt_number, amount_kes: tx.amount_kes },
  });

  return NextResponse.json({ ok: true });
}
