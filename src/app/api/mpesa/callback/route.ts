import { NextResponse } from 'next/server';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ ResultCode: 1, ResultDesc: 'Server not configured' }, { status: 503 });
  }

  try {
    const payload = await request.json();
    const stk = payload?.Body?.stkCallback;
    if (!stk || !stk.CheckoutRequestID) {
      return NextResponse.json({ ResultCode: 1, ResultDesc: 'Invalid callback payload' }, { status: 400 });
    }

    const checkoutRequestId = String(stk.CheckoutRequestID);
    const resultCode = Number(stk.ResultCode);
    const resultDesc = String(stk.ResultDesc || '');

    const tx = await dbQueryOne<{
      id: string;
      status: string;
      mpesa_receipt_number: string | null;
      category: string;
      amount_kes: number;
      event_id: string | null;
      project_id: string | null;
      payment_channel: string;
    }>(`select * from public.mpesa_transactions where checkout_request_id = $1 limit 1`, [checkoutRequestId]);

    if (!tx) {
      return NextResponse.json({ ResultCode: 0, ResultDesc: 'Accepted' });
    }

    if (tx.status === 'confirmed') {
      return NextResponse.json({ ResultCode: 0, ResultDesc: 'Already processed' });
    }

    if (resultCode === 0) {
      const items: Array<{ Name: string; Value?: string | number }> = stk.CallbackMetadata?.Item || [];
      const receipt = items.find((i) => i.Name === 'MpesaReceiptNumber')?.Value?.toString().trim() || '';

      await dbQuery(
        `update public.mpesa_transactions
         set status = 'confirmed', mpesa_receipt_number = $1, result_desc = $2, treasurer_verified = true, updated_at = now()
         where id = $3`,
        [receipt || null, resultDesc, tx.id]
      );

      if (receipt) {
        const existingCollection = await dbQueryOne<{ id: string }>(
          `select id from public.financial_collections where reference = $1 limit 1`,
          [receipt]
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
               (collection_date, category, amount_kes, event_id, project_id, payment_method, reference, treasurer_responsible, verified, remarks)
             values ($1,$2,$3,$4,$5,$6,$7,'Safaricom Daraja Verified',true,$8)`,
            [
              new Date().toISOString().slice(0, 10),
              mappedCategory,
              tx.amount_kes,
              tx.event_id || null,
              tx.project_id || null,
              tx.payment_channel,
              receipt,
              `Auto-verified via Daraja Callback (${resultDesc})`,
            ]
          );
        }
      }
    } else {
      await dbQuery(
        `update public.mpesa_transactions set status = $1, result_desc = $2, updated_at = now() where id = $3`,
        [resultCode === 1032 ? 'cancelled' : 'failed', resultDesc, tx.id]
      );
    }

    return NextResponse.json({ ResultCode: 0, ResultDesc: 'Callback processed' });
  } catch {
    return NextResponse.json({ ResultCode: 1, ResultDesc: 'Callback error' }, { status: 500 });
  }
}
