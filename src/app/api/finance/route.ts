import { NextResponse } from 'next/server';
import { createAdminSupabase, isServerSupabaseConfigured } from '@/lib/supabase/server';
import { getActorUuid, requirePermission, writeAuditLog } from '@/lib/auth-server';
import { canRectifyExisting } from '@/lib/permissions';

export async function GET() {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured yet.' }, { status: 503 });
  }
  const auth = await requirePermission('finance.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = createAdminSupabase();
  const [{ data: collections }, { data: expenditures }, { data: mpesaTx }] = await Promise.all([
    admin.from('financial_collections').select('*').order('collection_date', { ascending: false }),
    admin.from('financial_expenditures').select('*').order('expenditure_date', { ascending: false }),
    admin.from('mpesa_transactions').select('*').order('created_at', { ascending: false }).limit(100),
  ]);

  return NextResponse.json({
    collections: collections || [],
    expenditures: expenditures || [],
    mpesaTransactions: mpesaTx || [],
  });
}

export async function POST(request: Request) {
  const auth = await requirePermission('finance.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json();
  const kind = body.kind as 'collection' | 'expenditure';
  const admin = createAdminSupabase();

  if (kind === 'collection') {
    const amount = Number(body.amount_kes);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: 'Amount must be greater than zero.' }, { status: 400 });
    }
    const { data, error } = await admin
      .from('financial_collections')
      .insert({
        collection_date: body.collection_date,
        category: body.category,
        amount_kes: amount,
        event_id: body.event_id || null,
        project_id: body.project_id || null,
        payment_method: body.payment_method,
        reference: body.reference,
        treasurer_responsible: body.treasurer_responsible || auth.profile.full_name,
        verified: Boolean(body.verified),
        remarks: body.remarks || null,
        created_by: getActorUuid(auth.profile),
      })
      .select('*')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await writeAuditLog({
      actor: auth.profile,
      action: 'FINANCE_COLLECTION_RECORDED',
      targetTable: 'financial_collections',
      targetId: data.id,
      details: { amount_kes: amount, category: body.category, reference: body.reference },
    });

    return NextResponse.json({ item: data }, { status: 201 });
  }

  if (kind === 'expenditure') {
    const amount = Number(body.amount_kes);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: 'Amount must be greater than zero.' }, { status: 400 });
    }
    const { data, error } = await admin
      .from('financial_expenditures')
      .insert({
        expenditure_date: body.expenditure_date,
        purpose: body.purpose,
        amount_kes: amount,
        recipient_supplier: body.recipient_supplier,
        responsible_person: body.responsible_person || auth.profile.full_name,
        event_id: body.event_id || null,
        project_id: body.project_id || null,
        receipt_url: body.receipt_url || null,
        remarks: body.remarks || null,
        created_by: getActorUuid(auth.profile),
      })
      .select('*')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await writeAuditLog({
      actor: auth.profile,
      action: 'FINANCE_EXPENDITURE_RECORDED',
      targetTable: 'financial_expenditures',
      targetId: data.id,
      details: { amount_kes: amount, purpose: body.purpose },
    });

    return NextResponse.json({ item: data }, { status: 201 });
  }

  return NextResponse.json({ error: 'Invalid finance record kind.' }, { status: 400 });
}

export async function DELETE(request: Request) {
  const auth = await requirePermission('finance.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (!canRectifyExisting(auth.profile)) {
    return NextResponse.json(
      { error: 'Only the Manager or a permitted leader can delete financial entries.' },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const kind = searchParams.get('kind');
  const id = searchParams.get('id');
  if (!id || (kind !== 'collection' && kind !== 'expenditure')) {
    return NextResponse.json({ error: 'Valid kind and id are required.' }, { status: 400 });
  }

  const table = kind === 'collection' ? 'financial_collections' : 'financial_expenditures';
  const admin = createAdminSupabase();
  const { error } = await admin.from(table).delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAuditLog({
    actor: auth.profile,
    action: `FINANCE_${kind.toUpperCase()}_DELETED`,
    targetTable: table,
    targetId: id,
  });

  return NextResponse.json({ ok: true });
}
