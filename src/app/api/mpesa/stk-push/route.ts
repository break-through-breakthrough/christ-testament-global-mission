import { NextResponse } from 'next/server';
import { createAdminSupabase, isServerSupabaseConfigured } from '@/lib/supabase/server';
import { initiateDarajaStkPush } from '@/lib/mpesa';

export async function POST(request: Request) {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json(
      { error: 'Supabase database is not configured yet.' },
      { status: 503 }
    );
  }

  try {
    const body = await request.json();
    const phoneNumber = String(body.phoneNumber || '');
    const amountKes = Number(body.amountKes);
    const category = String(body.category || 'Missions');
    const paymentChannel = String(body.paymentChannel || 'M-Pesa Paybill');
    const projectId = body.projectId || null;
    const eventId = body.eventId || null;

    if (!Number.isFinite(amountKes) || amountKes < 10) {
      return NextResponse.json({ error: 'Minimum contribution amount is KES 10.' }, { status: 400 });
    }

    const darajaRes = await initiateDarajaStkPush({
      phoneNumber,
      amountKes,
      accountReference: category,
      transactionDesc: 'CTGM Contribution',
    });

    const admin = createAdminSupabase();
    const { data, error } = await admin
      .from('mpesa_transactions')
      .insert({
        merchant_request_id: darajaRes.merchantRequestId,
        checkout_request_id: darajaRes.checkoutRequestId,
        category,
        payment_channel: paymentChannel,
        amount_kes: amountKes,
        phone_number: darajaRes.msisdn,
        project_id: projectId,
        event_id: eventId,
        status: 'pending',
        result_desc: darajaRes.customerMessage,
      })
      .select('id, checkout_request_id, status, amount_kes, category')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      transaction: data,
      message: darajaRes.customerMessage || 'STK Push sent. Enter your M-Pesa PIN to confirm.',
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to initiate M-Pesa STK Push.' },
      { status: 503 }
    );
  }
}
