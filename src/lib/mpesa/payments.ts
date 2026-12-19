
import { dbQueryOne } from '@/lib/db';

export interface MpesaPaymentInput {
  phoneNumber: string;
  amountKes: number;
  category: string;
  paymentChannel: string;
  projectId?: string | null;
  eventId?: string | null;
}

export async function createPendingMpesaPayment(
  input: MpesaPaymentInput
) {
  return dbQueryOne<{
    id: string;
    checkout_request_id: string | null;
    status: string;
    amount_kes: number;
    category: string;
  }>(
    `INSERT INTO public.mpesa_transactions
       (category, payment_channel, amount_kes, phone_number,
        project_id, event_id, status, result_desc)
     VALUES ($1, $2, $3, $4, $5, $6, 'pending',
        'Preparing Safaricom STK Push request.')
     RETURNING id, checkout_request_id, status, amount_kes, category`,
    [
      input.category,
      input.paymentChannel,
      input.amountKes,
      input.phoneNumber,
      input.projectId || null,
      input.eventId || null,
    ]
  );
}

export async function attachMpesaCheckout(
  id: string,
  merchantRequestId: string,
  checkoutRequestId: string,
  customerMessage: string
) {
  return dbQueryOne(
    `UPDATE public.mpesa_transactions
     SET merchant_request_id = $1,
         checkout_request_id = $2,
         status = 'pending',
         result_desc = $3,
         updated_at = NOW()
     WHERE id = $4
     RETURNING id, checkout_request_id, status`,
    [merchantRequestId, checkoutRequestId, customerMessage, id]
  );
}

export async function markMpesaInitiationFailed(
  id: string,
  message: string
) {
  return dbQueryOne(
    `UPDATE public.mpesa_transactions
     SET status = 'failed',
         result_desc = $1,
         updated_at = NOW()
     WHERE id = $2
     RETURNING id, status`,
    [message.slice(0, 500), id]
  );
}
