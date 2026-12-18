"use client";
import { Button, Card, Stack, Typography } from "@mui/material";
import { AppShell } from "../components/AppShell";
import { LoginMethods } from "../components/LoginMethods";
import { useAppState } from "../state/AppState";
export default function Settings() {
  const { session, user, signOut, persona } = useAppState();
  return (
    <AppShell>
      <Stack spacing={3} sx={{ maxWidth: 520, my: 3 }}>
        <Typography variant="h1">My account</Typography>
        <Card sx={{ p: 3 }}>
          <Stack spacing={2}>
            <Typography variant="h3">{user.name}</Typography>
            <Typography>Project role: {persona}</Typography>
            <Typography>Google: {user.email || "Not linked"}</Typography>
            <Typography>Mobile: {user.phone || "Not linked"}</Typography>
            <Button variant="outlined" onClick={signOut}>
              Sign out
            </Button>
          </Stack>
        </Card>
        {(!user.phone || !user.email) && (
          <Card sx={{ p: 3 }}>
            <Stack spacing={2}>
              <Typography variant="h3">Link another login</Typography>
              <Typography>
                Verify a second login within five minutes of signing in. Linking
                signs out other sessions.
              </Typography>
              <LoginMethods session={session} link />
            </Stack>
          </Card>
        )}
      </Stack>
    </AppShell>
  );
}
