
export function formatKenyanMsisdn(input: string): string | null {
  const digits = String(input || '').replace(/\D/g, '');

  if (digits.startsWith('254') && digits.length === 12) return digits;
  if (digits.startsWith('0') && digits.length === 10) {
    return `254${digits.slice(1)}`;
  }
  if (
    (digits.startsWith('7') || digits.startsWith('1')) &&
    digits.length === 9
  ) {
    return `254${digits}`;
  }

  return null;
}

const REQUIRED_DARAJA_KEYS = [
  'MPESA_CONSUMER_KEY',
  'MPESA_CONSUMER_SECRET',
  'MPESA_SHORTCODE',
  'MPESA_PASSKEY',
  'MPESA_CALLBACK_URL',
] as const;

export function getMissingDarajaKeys(
  env: NodeJS.ProcessEnv = process.env
): string[] {
  return REQUIRED_DARAJA_KEYS.filter((key) => !env[key]?.trim());
}

export function isDarajaConfigured(
  env: NodeJS.ProcessEnv = process.env
): boolean {
  return getMissingDarajaKeys(env).length === 0;
}

function darajaBaseUrl(): string {
  return process.env.MPESA_ENVIRONMENT === 'production'
    ? 'https://api.safaricom.co.ke'
    : 'https://sandbox.safaricom.co.ke';
}

/**
 * Generate Safaricom timestamp using Kenya time.
 * Required format: YYYYMMDDHHmmss
 */
function darajaTimestamp(): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());

  const get = (type: string): string =>
    parts.find((part) => part.type === type)?.value ?? '';

  return (
    get('year') +
    get('month') +
    get('day') +
    get('hour') +
    get('minute') +
    get('second')
  );
}

export async function getDarajaAccessToken(): Promise<string> {
  const key = process.env.MPESA_CONSUMER_KEY;
  const secret = process.env.MPESA_CONSUMER_SECRET;

  if (!key || !secret) {
    throw new Error('Daraja Consumer Key or Consumer Secret is missing.');
  }

  const auth = Buffer.from(`${key}:${secret}`).toString('base64');

  const response = await fetch(
    `${darajaBaseUrl()}/oauth/v1/generate?grant_type=client_credentials`,
    {
      headers: {
        Authorization: `Basic ${auth}`,
      },
      cache: 'no-store',
    }
  );

  if (!response.ok) {
    throw new Error(
      `Safaricom Daraja OAuth failed (${response.status}). Check your credentials and environment.`
    );
  }

  const data = await response.json();

  if (!data.access_token) {
    throw new Error('Safaricom Daraja did not return an access token.');
  }

  return data.access_token as string;
}

export async function getDarajaDiagnostics(testOauth = false) {
  const missingKeys = getMissingDarajaKeys();
  const environment =
    process.env.MPESA_ENVIRONMENT === 'production'
      ? 'production'
      : 'sandbox';

  const callbackUrl =
    process.env.MPESA_CALLBACK_URL?.trim() ||
    '(Not set — configure your public HTTPS callback URL)';

  const configured = missingKeys.length === 0;

  let oauthReachable: boolean | undefined;
  let oauthMessage: string | undefined;

  if (testOauth) {
    if (!configured) {
      oauthReachable = false;
      oauthMessage = `Missing environment variables: ${missingKeys.join(', ')}`;
    } else {
      try {
        await getDarajaAccessToken();
        oauthReachable = true;
        oauthMessage = `Successfully obtained Safaricom Daraja ${environment} access token.`;
      } catch (error) {
        oauthReachable = false;
        oauthMessage =
          error instanceof Error
            ? error.message
            : 'Safaricom Daraja OAuth connection failed.';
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

export async function initiateDarajaStkPush(params: {
  phoneNumber: string;
  amountKes: number;
  accountReference: string;
  transactionDesc: string;
}) {
  if (!isDarajaConfigured()) {
    throw new Error(
      `Daraja is not configured. Missing: ${getMissingDarajaKeys().join(', ')}`
    );
  }

  const msisdn = formatKenyanMsisdn(params.phoneNumber);

  if (!msisdn) {
    throw new Error(
      'Enter a valid Kenyan M-Pesa number, for example 0712345678.'
    );
  }

  if (
    !Number.isFinite(params.amountKes) ||
    params.amountKes <= 0 ||
    !Number.isSafeInteger(Math.round(params.amountKes))
  ) {
    throw new Error('Enter a valid payment amount greater than zero.');
  }

  const shortcode = process.env.MPESA_SHORTCODE!.trim();
  const passkey = process.env.MPESA_PASSKEY!.trim();
  const tillNumber = process.env.MPESA_TILL_NUMBER?.trim();
  const transactionType =
    process.env.MPESA_TRANSACTION_TYPE?.trim() ||
    'CustomerPayBillOnline';

  if (
    transactionType === 'CustomerBuyGoodsOnline' &&
    !tillNumber
  ) {
    throw new Error(
      'MPESA_TILL_NUMBER is required for the configured Buy Goods transaction.'
    );
  }

  const timestamp = darajaTimestamp();

  const password = Buffer.from(
    `${shortcode}${passkey}${timestamp}`
  ).toString('base64');

  const accessToken = await getDarajaAccessToken();

  const accountReference =
    params.accountReference
      .replace(/[^a-zA-Z0-9 _-]/g, '')
      .trim()
      .slice(0, 12) || 'CTGM';

  const transactionDesc =
    params.transactionDesc
      .replace(/[^a-zA-Z0-9 _-]/g, '')
      .trim()
      .slice(0, 13) || 'Contribution';

  const payload = {
    BusinessShortCode: shortcode,
    Password: password,
    Timestamp: timestamp,
    TransactionType: transactionType,
    Amount: Math.round(params.amountKes),
    PartyA: msisdn,
    PartyB:
      transactionType === 'CustomerBuyGoodsOnline'
        ? tillNumber
        : shortcode,
    PhoneNumber: msisdn,
    CallBackURL: process.env.MPESA_CALLBACK_URL!.trim(),
    AccountReference: accountReference,
    TransactionDesc: transactionDesc,
  };

  const response = await fetch(
    `${darajaBaseUrl()}/mpesa/stkpush/v1/processrequest`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      cache: 'no-store',
    }
  );

  const data = await response.json();

  if (!response.ok || data.ResponseCode !== '0') {
    throw new Error(
      data.errorMessage ||
        data.ResponseDescription ||
        'Daraja STK Push request failed.'
    );
  }

  return {
    merchantRequestId: data.MerchantRequestID as string,
    checkoutRequestId: data.CheckoutRequestID as string,
    customerMessage: data.CustomerMessage as string,
    msisdn,
  };
}
