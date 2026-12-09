export function formatKenyanMsisdn(input: string): string | null {
  const digits = String(input || '').replace(/\D/g, '');
  if (digits.startsWith('254') && digits.length === 12) return digits;
  if (digits.startsWith('0') && digits.length === 10) return `254${digits.slice(1)}`;
  if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) return `254${digits}`;
  return null;
}

const REQUIRED_DARAJA_KEYS = [
  'MPESA_CONSUMER_KEY',
  'MPESA_CONSUMER_SECRET',
  'MPESA_SHORTCODE',
  'MPESA_PASSKEY',
  'MPESA_CALLBACK_URL',
] as const;

export function getMissingDarajaKeys(env: NodeJS.ProcessEnv = process.env): string[] {
  return REQUIRED_DARAJA_KEYS.filter((k) => !env[k]?.trim());
}

export function isDarajaConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return getMissingDarajaKeys(env).length === 0;
}

export async function getDarajaDiagnostics(testOauth = false) {
  const missingKeys = getMissingDarajaKeys();
  const environment = process.env.MPESA_ENVIRONMENT === 'production' ? 'production' : 'sandbox';
  const callbackUrl =
    process.env.MPESA_CALLBACK_URL?.trim() ||
    '(Not set — configure https://<your-domain>/api/mpesa/callback)';
  const configured = missingKeys.length === 0;

  let oauthReachable: boolean | undefined;
  let oauthMessage: string | undefined;

  if (testOauth) {
    if (!configured) {
      oauthReachable = false;
      oauthMessage = `Cannot test OAuth until missing env vars are set: ${missingKeys.join(', ')}`;
    } else {
      try {
        await getDarajaAccessToken();
        oauthReachable = true;
        oauthMessage = `Successfully obtained Safaricom Daraja ${environment} access token.`;
      } catch (err) {
        oauthReachable = false;
        oauthMessage = err instanceof Error ? err.message : 'Safaricom Daraja OAuth connection failed.';
      }
    }
  }

  return {
    configured,
    environment,
    callbackUrl,
    missingKeys,
    oauthReachable,
    oauthMessage,
  };
}

function darajaBaseUrl(): string {
  return process.env.MPESA_ENVIRONMENT === 'production'
    ? 'https://api.safaricom.co.ke'
    : 'https://sandbox.safaricom.co.ke';
}

function darajaTimestamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    now.getFullYear().toString() +
    pad(now.getMonth() + 1) +
    pad(now.getDate()) +
    pad(now.getHours()) +
    pad(now.getMinutes()) +
    pad(now.getSeconds())
  );
}

export async function getDarajaAccessToken(): Promise<string> {
  const key = process.env.MPESA_CONSUMER_KEY!;
  const secret = process.env.MPESA_CONSUMER_SECRET!;
  const auth = Buffer.from(`${key}:${secret}`).toString('base64');

  const res = await fetch(
    `${darajaBaseUrl()}/oauth/v1/generate?grant_type=client_credentials`,
    {
      headers: { Authorization: `Basic ${auth}` },
      cache: 'no-store',
    }
  );

  if (!res.ok) {
    throw new Error(`Safaricom Daraja OAuth failed (${res.status}). Verify MPESA credentials.`);
  }
  const json = await res.json();
  if (!json.access_token) {
    throw new Error('Safaricom Daraja did not return an access_token.');
  }
  return json.access_token;
}

export async function initiateDarajaStkPush(params: {
  phoneNumber: string;
  amountKes: number;
  accountReference: string;
  transactionDesc: string;
}) {
  if (!isDarajaConfigured()) {
    throw new Error(
      'Safaricom Daraja STK Push is not configured yet. Please configure MPESA_CONSUMER_KEY, MPESA_CONSUMER_SECRET, MPESA_SHORTCODE, MPESA_PASSKEY, and MPESA_CALLBACK_URL in .env.local, or use the official Paybill / Till details configured by the Treasurer.'
    );
  }

  const msisdn = formatKenyanMsisdn(params.phoneNumber);
  if (!msisdn) {
    throw new Error('Enter a valid Kenyan M-Pesa phone number (07XXXXXXXX or 2547XXXXXXXX).');
  }

  const shortcode = process.env.MPESA_SHORTCODE!;
  const tillNumber = process.env.MPESA_TILL_NUMBER?.trim() || '';
  const passkey = process.env.MPESA_PASSKEY!;
  const timestamp = darajaTimestamp();
  const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString('base64');
  const accessToken = await getDarajaAccessToken();
  const txType =
    process.env.MPESA_TRANSACTION_TYPE?.trim() ||
    (tillNumber ? 'CustomerBuyGoodsOnline' : 'CustomerPayBillOnline');

  const sanitizedRef =
    params.accountReference.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 12) || 'CTGM';
  const sanitizedDesc =
    params.transactionDesc.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 13) || 'Contribution';

  const payload = {
    BusinessShortCode: shortcode,
    Password: password,
    Timestamp: timestamp,
    TransactionType: txType,
    Amount: Math.round(params.amountKes),
    PartyA: msisdn,
    PartyB: txType === 'CustomerBuyGoodsOnline' && tillNumber ? tillNumber : shortcode,
    PhoneNumber: msisdn,
    CallBackURL: process.env.MPESA_CALLBACK_URL!,
    AccountReference: sanitizedRef,
    TransactionDesc: sanitizedDesc,
  };

  const res = await fetch(`${darajaBaseUrl()}/mpesa/stkpush/v1/processrequest`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    cache: 'no-store',
  });

  const data = await res.json();
  if (!res.ok || data.ResponseCode !== '0') {
    throw new Error(data.errorMessage || data.ResponseDescription || 'Daraja STK Push request failed.');
  }

  return {
    merchantRequestId: data.MerchantRequestID as string,
    checkoutRequestId: data.CheckoutRequestID as string,
    customerMessage: data.CustomerMessage as string,
    msisdn,
  };
}
