
import { getMpesaConfig } from "./config";

export async function getMpesaAccessToken(): Promise<string> {
  const config = getMpesaConfig();

  const credentials = Buffer.from(
    `${config.consumerKey}:${config.consumerSecret}`
  ).toString("base64");

  const response = await fetch(
    `${config.baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
    {
      method: "GET",
      headers: {
        Authorization: `Basic ${credentials}`,
      },
      cache: "no-store",
    }
  );

  if (!response.ok) {
    throw new Error("Failed to authenticate with M-Pesa Daraja");
  }

  const data = await response.json();

  if (!data.access_token) {
    throw new Error("M-Pesa access token was not returned");
  }

  return data.access_token;
}
