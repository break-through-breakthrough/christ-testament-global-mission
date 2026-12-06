import { NextResponse } from 'next/server';
import { dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { initiateDarajaStkPush } from '@/lib/mpesa';

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database is not configured yet.' }, { status: 503 });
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

    const data = await dbQueryOne(
      `insert into public.mpesa_transactions
         (merchant_request_id, checkout_request_id, category, payment_channel, amount_kes, phone_number, project_id, event_id, status, result_desc)
       values ($1,$2,$3,$4,$5,$6,$7,$8,'pending',$9)
       returning id, checkout_request_id, status, amount_kes, category`,
      [
        darajaRes.merchantRequestId,
        darajaRes.checkoutRequestId,
        category,
        paymentChannel,
        amountKes,
        darajaRes.msisdn,
        projectId,
        eventId,
        darajaRes.customerMessage,
      ]
    );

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
