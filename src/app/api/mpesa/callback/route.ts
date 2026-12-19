
import { NextResponse } from 'next/server';
import {
  dbQuery,
  dbQueryOne,
  isDatabaseConfigured,
} from '@/lib/db';

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { ResultCode: 1, ResultDesc: 'Server not configured' },
      { status: 503 }
    );
  }

  try {
    const payload = await request.json();
    const stk = payload?.Body?.stkCallback;

    if (!stk?.CheckoutRequestID) {
      return NextResponse.json(
        { ResultCode: 1, ResultDesc: 'Invalid callback payload' },
        { status: 400 }
      );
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
    }>(
      `SELECT id, status, mpesa_receipt_number, category,
              amount_kes, event_id, project_id, payment_channel
       FROM public.mpesa_transactions
       WHERE checkout_request_id = $1
       LIMIT 1`,
      [checkoutRequestId]
    );

    if (!tx) {
      // Do not silently acknowledge an unmatched payment.
      return NextResponse.json(
        { ResultCode: 1, ResultDesc: 'Transaction not found' },
        { status: 404 }
      );
    }

    if (resultCode !== 0) {
      if (tx.status !== 'confirmed') {
        await dbQuery(
          `UPDATE public.mpesa_transactions
           SET status = $1,
               result_desc = $2,
               updated_at = NOW()
           WHERE id = $3`,
          [
            resultCode === 1032 ? 'cancelled' : 'failed',
            resultDesc,
            tx.id,
          ]
        );
      }

      return NextResponse.json({
        ResultCode: 0,
        ResultDesc: 'Failed or cancelled payment recorded',
      });
    }

    const items: Array<{
      Name: string;
      Value?: string | number;
    }> = stk.CallbackMetadata?.Item || [];

    const getValue = (name: string) =>
      items.find((item) => item.Name === name)?.Value;

    const receipt = String(getValue('MpesaReceiptNumber') || '').trim();
    const paidAmount = Number(getValue('Amount'));

    if (!receipt) {
      return NextResponse.json(
        { ResultCode: 1, ResultDesc: 'Successful callback has no receipt number' },
        { status: 400 }
      );
    }

    if (!Number.isFinite(paidAmount) || paidAmount !== Number(tx.amount_kes)) {
      return NextResponse.json(
        { ResultCode: 1, ResultDesc: 'Payment amount does not match transaction' },
        { status: 400 }
      );
    }

    // Confirm the transaction and save its Safaricom receipt.
    await dbQuery(
      `UPDATE public.mpesa_transactions
       SET status = 'confirmed',
           mpesa_receipt_number = $1,
           result_desc = $2,
           treasurer_verified = TRUE,
           updated_at = NOW()
       WHERE id = $3`,
      [receipt, resultDesc, tx.id]
    );

    // Check whether this receipt is already in CTGM financial records.
    const existingCollection = await dbQueryOne<{ id: string }>(
      `SELECT id
       FROM public.financial_collections
       WHERE reference = $1
       LIMIT 1`,
      [receipt]
    );

    if (!existingCollection) {
      const allowedCategories = [
        'Missions',
        'Evangelism',
        'Conferences',
        'Projects',
        'Offerings',
        'Donations',
        'Fundraising',
      ];

      const mappedCategory = allowedCategories.includes(tx.category)
        ? tx.category
        : 'Other';

      await dbQuery(
        `INSERT INTO public.financial_collections
          (collection_date, category, amount_kes, event_id,
           project_id, payment_method, reference,
           treasurer_responsible, verified, remarks)
         VALUES
          ($1, $2, $3, $4, $5, $6, $7,
           'Safaricom Daraja Verified', TRUE, $8)`,
        [
          new Date().toISOString().slice(0, 10),
          mappedCategory,
          paidAmount,
          tx.event_id || null,
          tx.project_id || null,
          tx.payment_channel,
          receipt,
          `Automatically verified through Safaricom Daraja. ${resultDesc}`,
        ]
      );
    }

    return NextResponse.json({
      ResultCode: 0,
      ResultDesc: 'Payment successfully verified and recorded',
    });

  } catch (error) {
    console.error('CTGM M-Pesa callback error:', error);

    return NextResponse.json(
      { ResultCode: 1, ResultDesc: 'Callback processing failed' },
      { status: 500 }
    );
  }
}
