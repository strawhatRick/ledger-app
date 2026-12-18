import { OAuth2Client } from "google-auth-library";
import { check } from "./access";

export interface Providers {
  clientId?: string;
  sms: boolean;
  google(
    credential: string,
    nonce: string,
  ): Promise<{ sub: string; email: string }>;
  send(phone: string): Promise<string>;
  verify(reqId: string, otp: string): Promise<boolean>;
}

export function providers(): Providers {
  const {
    GOOGLE_CLIENT_ID: clientId,
    MSG91_AUTH_KEY: key,
    MSG91_WIDGET_ID: widgetId,
  } = process.env;
  const client = new OAuth2Client(clientId);
  async function widget(action: string, body: Record<string, string>) {
    check(key && widgetId, 503, "Mobile sign-in is not configured");
    const result = await fetch(
      "https://api.msg91.com/api/v5/widget/" + action,
      {
        method: "POST",
        headers: { authkey: key, "Content-Type": "application/json" },
        body: JSON.stringify({ widgetId, ...body }),
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      },
    ).catch(() => null);
    check(result?.ok, 503, "SMS service unavailable");
    const data = (await result.json()) as { type?: string; message?: string };
    return data.type === "success" && typeof data.message === "string"
      ? data.message
      : null;
  }
  return {
    clientId,
    sms: Boolean(key && widgetId),
    async google(credential, nonce) {
      check(clientId, 503, "Google login is not configured");
      const ticket = await client
        .verifyIdToken({ idToken: credential, audience: clientId })
        .catch(() => null);
      const payload = ticket?.getPayload();
      check(
        payload?.email_verified &&
          payload.email &&
          payload.sub &&
          "nonce" in payload &&
          payload.nonce === nonce,
        401,
        "Invalid Google login",
      );
      check(
        payload.email.toLowerCase().endsWith("@gmail.com") || payload.hd,
        403,
        "Use a Gmail or Google Workspace account, or request a mobile invitation",
      );
      return { sub: payload.sub, email: payload.email.toLowerCase() };
    },
    async send(number) {
      const requestId = await widget("sendOtp", {
        identifier: number.slice(1),
      });
      check(requestId, 503, "Cannot send code right now");
      return requestId;
    },
    async verify(reqId, otp) {
      return Boolean(await widget("verifyOtp", { reqId, otp }));
    },
  };
}
