import { NextResponse } from 'next/server';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { getActorUuid, requirePermission, writeAuditLog } from '@/lib/auth-server';
import { canRectifyExisting } from '@/lib/permissions';

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database is not configured yet.' }, { status: 503 });
  }
  const auth = await requirePermission('finance.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const [collections, expenditures, mpesaTransactions] = await Promise.all([
    dbQuery(`select * from public.financial_collections order by collection_date desc`),
    dbQuery(`select * from public.financial_expenditures order by expenditure_date desc`),
    dbQuery(`select * from public.mpesa_transactions order by created_at desc limit 100`),
  ]);

  return NextResponse.json({ collections, expenditures, mpesaTransactions });
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database is not configured yet.' }, { status: 503 });
  }
  const auth = await requirePermission('finance.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json();
  const kind = body.kind as 'collection' | 'expenditure';

  if (kind === 'collection') {
    const amount = Number(body.amount_kes);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: 'Amount must be greater than zero.' }, { status: 400 });
    }
    const item = await dbQueryOne<{ id: string }>(
      `insert into public.financial_collections
         (collection_date, category, amount_kes, event_id, project_id, payment_method, reference, treasurer_responsible, verified, remarks, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       returning *`,
      [
        body.collection_date,
        body.category,
        amount,
        body.event_id || null,
        body.project_id || null,
        body.payment_method,
        body.reference,
        body.treasurer_responsible || auth.profile.full_name,
        Boolean(body.verified),
        body.remarks || null,
        getActorUuid(auth.profile),
      ]
    );

    await writeAuditLog({
      actor: auth.profile,
      action: 'FINANCE_COLLECTION_RECORDED',
      targetTable: 'financial_collections',
      targetId: String(item?.id || ''),
      details: { amount_kes: amount, category: body.category, reference: body.reference },
    });

    return NextResponse.json({ item }, { status: 201 });
  }

  if (kind === 'expenditure') {
    const amount = Number(body.amount_kes);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: 'Amount must be greater than zero.' }, { status: 400 });
    }
    const item = await dbQueryOne<{ id: string }>(
      `insert into public.financial_expenditures
         (expenditure_date, purpose, amount_kes, recipient_supplier, responsible_person, event_id, project_id, receipt_url, remarks, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       returning *`,
      [
        body.expenditure_date,
        body.purpose,
        amount,
        body.recipient_supplier,
        body.responsible_person || auth.profile.full_name,
        body.event_id || null,
        body.project_id || null,
        body.receipt_url || null,
        body.remarks || null,
        getActorUuid(auth.profile),
      ]
    );

    await writeAuditLog({
      actor: auth.profile,
      action: 'FINANCE_EXPENDITURE_RECORDED',
      targetTable: 'financial_expenditures',
      targetId: String(item?.id || ''),
      details: { amount_kes: amount, purpose: body.purpose },
    });

    return NextResponse.json({ item }, { status: 201 });
  }

  return NextResponse.json({ error: 'Invalid finance record kind.' }, { status: 400 });
}

export async function DELETE(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured.' }, { status: 503 });
  }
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
  await dbQuery(`delete from public.${table} where id = $1`, [id]);

  await writeAuditLog({
    actor: auth.profile,
    action: `FINANCE_${kind.toUpperCase()}_DELETED`,
    targetTable: table,
    targetId: id,
  });

  return NextResponse.json({ ok: true });
}
