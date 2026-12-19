
export function getMpesaConfig() {
  const environment = process.env.MPESA_ENVIRONMENT || "sandbox";

  if (!["sandbox", "production"].includes(environment)) {
    throw new Error("Invalid M-Pesa environment");
  }

  const baseUrl =
    environment === "production"
      ? "https://api.safaricom.co.ke"
      : "https://sandbox.safaricom.co.ke";

  const requiredVariables = [
    "MPESA_CONSUMER_KEY",
    "MPESA_CONSUMER_SECRET",
    "MPESA_SHORTCODE",
    "MPESA_PASSKEY",
    "MPESA_CALLBACK_URL",
  ];

  for (const variable of requiredVariables) {
    if (!process.env[variable]) {
      throw new Error(`Missing environment variable: ${variable}`);
    }
  }

  return {
    environment,
    baseUrl,
    consumerKey: process.env.MPESA_CONSUMER_KEY!,
    consumerSecret: process.env.MPESA_CONSUMER_SECRET!,
    shortcode: process.env.MPESA_SHORTCODE!,
    passkey: process.env.MPESA_PASSKEY!,
    callbackUrl: process.env.MPESA_CALLBACK_URL!,
    transactionType:
      process.env.MPESA_TRANSACTION_TYPE || "CustomerPayBillOnline",
  };
}
