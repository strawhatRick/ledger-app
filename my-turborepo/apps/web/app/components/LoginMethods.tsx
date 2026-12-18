"use client";
import {
  Alert,
  Box,
  Button,
  Divider,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import Script from "next/script";
import { useState, useEffect, useRef } from "react";
import { requestJson } from "../lib/api";
import type { Session } from "../state/AppState";

type GoogleLogin = {
  initialize: (options: {
    client_id: string;
    nonce: string;
    callback: (response: { credential: string }) => void;
  }) => void;
  renderButton: (node: HTMLElement, options: object) => void;
};
declare global {
  interface Window {
    google?: { accounts: { id: GoogleLogin } };
  }
}

export function LoginMethods({
  session,
  link = false,
}: {
  session: Session;
  link?: boolean;
}) {
  const button = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [number, setNumber] = useState("");
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState("");
  const [retry, setRetry] = useState(0);
  const [generation, setGeneration] = useState(0);
  const [invite] = useState(() =>
    link ? "" : new URLSearchParams(location.hash.slice(1)).get("invite") || "",
  );
  const clientId = link && session.user?.email ? undefined : session.clientId;
  const sms = session.sms && (!link || !session.user?.phone);
  const target = link ? "/settings" : "/";
  useEffect(() => {
    if (!retry) return;
    const timer = setTimeout(() => setRetry(retry - 1), 1000);
    return () => clearTimeout(timer);
  }, [retry]);
  useEffect(() => {
    if (!ready || !clientId) return;
    let cancelled = false;
    requestJson<{ nonce: string }>("/auth/nonce", "POST")
      .then(({ nonce }) => {
        if (cancelled || !button.current || !window.google) return;
        const login = window.google.accounts.id;
        login.initialize({
          client_id: clientId,
          nonce,
          callback: async ({ credential }) => {
            if (cancelled) return;
            setBusy(true);
            setError("");
            try {
              await requestJson("/auth/google", "POST", {
                credential,
                nonce,
                invite,
                link,
              });
              location.replace(target);
            } catch (e) {
              setError(
                e instanceof Error ? e.message : "Google sign-in failed",
              );
              setGeneration((n) => n + 1);
              setBusy(false);
            }
          },
        });
        button.current.replaceChildren();
        login.renderButton(button.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: "continue_with",
        });
      })
      .catch(() => setError("Google sign-in unavailable. Refresh to retry."));
    return () => {
      cancelled = true;
    };
  }, [clientId, generation, ready, link, invite, target]);
  async function mobile(verify: boolean) {
    setError("");
    setBusy(true);
    try {
      if (verify) {
        await requestJson("/auth/otp/verify", "POST", {
          challenge,
          otp: code,
          invite,
          link,
        });
        location.replace(target);
      } else {
        const result = await requestJson<{ challenge: string }>(
          "/auth/otp/send",
          "POST",
          { phone: number, invite, link },
        );
        setChallenge(result.challenge);
        setCode("");
        setRetry(60);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to sign in");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Stack spacing={2.5}>
      {invite && (
        <Alert severity="info">
          Invitation detected. Use the email or mobile number your Owner
          invited.
        </Alert>
      )}
      {error && <Alert severity="error">{error}</Alert>}
      {clientId && (
        <>
          <Script
            src="https://accounts.google.com/gsi/client"
            onReady={() => setReady(true)}
            onError={() => setError("Google sign-in could not load.")}
          />
          <Box
            ref={button}
            sx={{
              alignSelf: "center",
              minHeight: 40,
              pointerEvents: busy ? "none" : "auto",
            }}
          />
        </>
      )}
      {clientId && sms && <Divider>or</Divider>}
      {sms && (
        <Stack
          spacing={2}
          component="form"
          onSubmit={(e) => {
            e.preventDefault();
            void mobile(Boolean(challenge));
          }}
        >
          <TextField
            label="Indian mobile number"
            autoComplete="tel"
            type="tel"
            required
            placeholder="+91 98765 43210"
            value={number}
            disabled={busy || Boolean(challenge)}
            onChange={(e) => setNumber(e.target.value)}
          />
          {challenge && (
            <>
              <Typography variant="body2">
                If eligible, you will receive a code. It expires in five
                minutes.
              </Typography>
              <TextField
                autoComplete="one-time-code"
                label="Verification code"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                slotProps={{
                  htmlInput: { inputMode: "numeric", maxLength: 8 },
                }}
              />
            </>
          )}
          <Button
            size="large"
            variant="contained"
            type="submit"
            disabled={busy || (!challenge && retry > 0)}
          >
            {busy
              ? "Please wait..."
              : challenge
                ? "Verify code"
                : "Send SMS code"}
          </Button>
          {challenge && (
            <Stack direction="row" sx={{ justifyContent: "space-between" }}>
              <Button disabled={busy} onClick={() => setChallenge("")}>
                Change number
              </Button>
              <Button
                disabled={busy || retry > 0}
                onClick={() => mobile(false)}
              >
                Resend {retry ? retry + "s" : ""}
              </Button>
            </Stack>
          )}
        </Stack>
      )}
      {!clientId && !sms && (
        <Alert severity="info">
          {link
            ? "No other sign-in method is available."
            : "Sign-in is not configured. Ask the administrator to configure Google or SMS on the API server."}
        </Alert>
      )}
    </Stack>
  );
}
