
import { NextResponse } from 'next/server';
import { initiateDarajaStkPush, formatKenyanMsisdn } from '@/lib/mpesa';
import {
  createPendingMpesaPayment,
  attachMpesaCheckout,
  markMpesaInitiationFailed,
} from '@/lib/mpesa/payments';

export async function POST(request: Request) {
  let pendingTransactionId: string | null = null;

  try {
    const body = await request.json();

    const phoneNumber = formatKenyanMsisdn(
      String(body.phoneNumber || '')
    );

    const amountKes = Number(body.amountKes);
    const category = String(body.category || 'Donations');
    const paymentChannel = String(
      body.paymentChannel || 'M-Pesa Buy Goods'
    );

    const projectId = body.projectId || null;
    const eventId = body.eventId || null;

    if (!phoneNumber) {
      return NextResponse.json(
        { error: 'Enter a valid Kenyan M-Pesa phone number.' },
        { status: 400 }
      );
    }

    if (
      !Number.isSafeInteger(amountKes) ||
      amountKes < 10 ||
      amountKes > 250000
    ) {
      return NextResponse.json(
        { error: 'Enter an amount between KES 10 and KES 250,000.' },
        { status: 400 }
      );
    }

    const allowedCategories = [
      'Missions',
      'Evangelism',
      'Conferences',
      'Projects',
      'Offerings',
      'Donations',
      'Fundraising',
      'Events',
      'Membership',
      'Registration',
    ];

    if (!allowedCategories.includes(category)) {
      return NextResponse.json(
        { error: 'Invalid payment category.' },
        { status: 400 }
      );
    }

    // First create a pending transaction in Neon.
    const pending = await createPendingMpesaPayment({
      phoneNumber,
      amountKes,
      category,
      paymentChannel,
      projectId,
      eventId,
    });

    if (!pending?.id) {
      throw new Error('Could not create the payment record.');
    }

    pendingTransactionId = String(pending.id);

    // Then request the Safaricom STK Push.
    const darajaRes = await initiateDarajaStkPush({
      phoneNumber,
      amountKes,
      accountReference: category,
      transactionDesc: 'CTGM Contribution',
    });

    // Attach Safaricom request identifiers to the pending record.
    const updated = await attachMpesaCheckout(
      pendingTransactionId,
      darajaRes.merchantRequestId,
      darajaRes.checkoutRequestId,
      darajaRes.customerMessage || 'STK Push sent.'
    );

    if (!updated) {
      throw new Error(
        'STK Push was sent, but the transaction record could not be updated. Contact the CTGM administrator before retrying.'
      );
    }

    return NextResponse.json({
      success: true,
      transaction: updated,
      message:
        darajaRes.customerMessage ||
        'STK Push sent. Enter your M-Pesa PIN to complete payment.',
    });

  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Unable to initiate M-Pesa payment.';

    if (pendingTransactionId) {
      try {
        await markMpesaInitiationFailed(
          pendingTransactionId,
          message
        );
      } catch {
        // Keep the original error response.
      }
    }

    return NextResponse.json(
      { success: false, error: message },
      { status: 400 }
    );
  }
}
