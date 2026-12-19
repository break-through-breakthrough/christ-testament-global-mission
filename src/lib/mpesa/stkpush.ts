
import { getMpesaConfig } from "./config";
import { getMpesaAccessToken } from "./auth";

interface STKPushInput {
  phoneNumber: string;
  amount: number;
  accountReference: string;
  transactionDesc?: string;
}

export async function initiateSTKPush(input: STKPushInput) {
  const config = getMpesaConfig();
  const token = await getMpesaAccessToken();

  const phone = input.phoneNumber.replace(/\D/g, "");

  if (!/^2547\d{8}$|^2541\d{8}$/.test(phone)) {
    throw new Error("Enter a valid Kenyan M-Pesa phone number");
  }

  if (
    !Number.isSafeInteger(input.amount) ||
    input.amount < 1 ||
    input.amount > 250000
  ) {
    throw new Error("Invalid M-Pesa transaction amount");
  }

  if (!/^[a-zA-Z0-9]{1,12}$/.test(input.accountReference)) {
    throw new Error("Account reference must be 1-12 letters or numbers");
  }

  const timestamp = new Date()
    .toLocaleString("en-GB", {
      timeZone: "Africa/Nairobi",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
    .replace(/\D/g, "");

  const password = Buffer.from(
    `${config.shortcode}${config.passkey}${timestamp}`
  ).toString("base64");

  const payload = {
    BusinessShortCode: config.shortcode,
    Password: password,
    Timestamp: timestamp,
    TransactionType: config.transactionType,
    Amount: input.amount,
    PartyA: phone,
    PartyB: config.shortcode,
    PhoneNumber: phone,
    CallBackURL: config.callbackUrl,
    AccountReference: input.accountReference,
    TransactionDesc:
      input.transactionDesc || "CTGM Payment",
  };

  const response = await fetch(
    `${config.baseUrl}/mpesa/stkpush/v1/processrequest`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      cache: "no-store",
    }
  );

  const data = await response.json();

  if (!response.ok || data.ResponseCode !== "0") {
    throw new Error(
      data.errorMessage ||
      data.ResponseDescription ||
      "M-Pesa STK Push request failed"
    );
  }

  return data;
}
