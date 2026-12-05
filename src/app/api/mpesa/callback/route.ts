import { NextResponse } from 'next/server';
import { createAdminSupabase, isServerSupabaseConfigured } from '@/lib/supabase/server';

export async function POST(request: Request) {
  if (!isServerSupabaseConfigured()) {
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
    const admin = createAdminSupabase();

    const { data: tx } = await admin
      .from('mpesa_transactions')
      .select('*')
      .eq('checkout_request_id', checkoutRequestId)
      .maybeSingle();

    if (!tx) {
      return NextResponse.json({ ResultCode: 0, ResultDesc: 'Accepted' });
    }

    if (resultCode === 0) {
      const items: Array<{ Name: string; Value?: string | number }> = stk.CallbackMetadata?.Item || [];
      const receipt =
        items.find((i) => i.Name === 'MpesaReceiptNumber')?.Value?.toString() || '';

      await admin
        .from('mpesa_transactions')
        .update({
          status: 'confirmed',
          mpesa_receipt_number: receipt,
          result_desc: resultDesc,
          treasurer_verified: true,
          updated_at: new Date().toISOString(),
        })
        .eq('id', tx.id);

      if (receipt) {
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
          reference: receipt,
          treasurer_responsible: 'Safaricom Daraja Verified',
          verified: true,
          remarks: `Auto-verified via Daraja Callback (${resultDesc})`,
        });
      }
    } else {
      await admin
        .from('mpesa_transactions')
        .update({
          status: resultCode === 1032 ? 'cancelled' : 'failed',
          result_desc: resultDesc,
          updated_at: new Date().toISOString(),
        })
        .eq('id', tx.id);
    }

    return NextResponse.json({ ResultCode: 0, ResultDesc: 'Callback processed' });
  } catch {
    return NextResponse.json({ ResultCode: 1, ResultDesc: 'Callback error' }, { status: 500 });
  }
}
