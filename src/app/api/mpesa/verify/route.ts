import { NextResponse } from 'next/server';
import { createAdminSupabase, isServerSupabaseConfigured } from '@/lib/supabase/server';
import { getActorUuid, requirePermission, writeAuditLog } from '@/lib/auth-server';

// Poll status of a Daraja STK Push transaction
export async function GET(request: Request) {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 });
  }
  const { searchParams } = new URL(request.url);
  const checkoutRequestId = searchParams.get('checkoutRequestId');
  if (!checkoutRequestId) {
    return NextResponse.json({ error: 'checkoutRequestId is required.' }, { status: 400 });
  }

  const admin = createAdminSupabase();
  const { data, error } = await admin
    .from('mpesa_transactions')
    .select('id, checkout_request_id, status, mpesa_receipt_number, result_desc, amount_kes, category')
    .eq('checkout_request_id', checkoutRequestId)
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ error: 'Transaction not found.' }, { status: 404 });
  }

  return NextResponse.json({ transaction: data });
}

// Submit a manual M-Pesa reference for Treasurer verification (stays pending until Treasurer confirms!)
export async function POST(request: Request) {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 });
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

  const admin = createAdminSupabase();
  const { data, error } = await admin
    .from('mpesa_transactions')
    .insert({
      checkout_request_id: `MANUAL-${receiptCode}-${Date.now()}`,
      category,
      payment_channel: paymentChannel,
      amount_kes: amountKes,
      phone_number: phoneNumber || 'N/A',
      project_id: body.projectId || null,
      event_id: body.eventId || null,
      status: 'pending',
      mpesa_receipt_number: receiptCode,
      result_desc: 'Submitted by contributor; awaiting Treasurer verification.',
      treasurer_verified: false,
    })
    .select('id, status, mpesa_receipt_number, amount_kes, category')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ transaction: data }, { status: 201 });
}

// Treasurer verifies or rejects a pending M-Pesa transaction
export async function PATCH(request: Request) {
  const auth = await requirePermission('mpesa.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json();
  const txId = String(body.id || '');
  const decision = body.decision as 'confirm' | 'fail';

  if (!txId || (decision !== 'confirm' && decision !== 'fail')) {
    return NextResponse.json({ error: 'Valid transaction id and decision are required.' }, { status: 400 });
  }

  const admin = createAdminSupabase();
  const { data: tx } = await admin.from('mpesa_transactions').select('*').eq('id', txId).maybeSingle();
  if (!tx) return NextResponse.json({ error: 'Transaction not found.' }, { status: 404 });

  const actorUuid = getActorUuid(auth.profile);

  if (decision === 'confirm') {
    await admin
      .from('mpesa_transactions')
      .update({
        status: 'confirmed',
        treasurer_verified: true,
        verified_by: actorUuid,
        updated_at: new Date().toISOString(),
      })
      .eq('id', txId);

    const mappedCategory = ['Missions', 'Evangelism', 'Conferences', 'Projects', 'Offerings', 'Donations', 'Fundraising'].includes(tx.category)
      ? tx.category
      : 'Other';

    await admin.from('financial_collections').insert({
      collection_date: new Date().toISOString().slice(0, 10),
      category: mappedCategory,
      amount_kes: tx.amount_kes,
      event_id: tx.event_id || null,
      project_id: tx.project_id || null,
      payment_method: tx.payment_channel,
      reference: tx.mpesa_receipt_number || tx.checkout_request_id || tx.id,
      treasurer_responsible: auth.profile.full_name,
      verified: true,
      remarks: 'Verified by Mission Treasurer',
      created_by: actorUuid,
    });
  } else {
    await admin
      .from('mpesa_transactions')
      .update({
        status: 'failed',
        treasurer_verified: false,
        verified_by: actorUuid,
        updated_at: new Date().toISOString(),
      })
      .eq('id', txId);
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
