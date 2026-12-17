"use client";

import { Box, Card, CardContent, Stack, Typography } from "@mui/material";
import { AppShell } from "../components/AppShell";
import { useAppState } from "../state/AppState";

export default function SettingsPage() {
  const { activeTenantName, activeProjectName, persona } = useAppState();

  return (
    <AppShell>
      <Box sx={{ mt: 2, mb: 4 }}>
        <Typography variant="h1" sx={{ fontSize: { xs: 36, md: 42 } }}>Settings</Typography>
        <Typography color="text.secondary">Review the current UI session context.</Typography>
      </Box>
      <Card sx={{ maxWidth: 720 }}>
        <CardContent>
          <Stack spacing={2}>
            <Typography variant="h2">Demo session</Typography>
            <Typography><strong>Tenant:</strong> {activeTenantName}</Typography>
            <Typography><strong>Project:</strong> {activeProjectName}</Typography>
            <Typography><strong>Persona:</strong> {persona}</Typography>
            <Typography color="text.secondary">
              Tenant isolation, authentication, and permission enforcement will be connected to the backend in a later phase.
            </Typography>
          </Stack>
        </CardContent>
      </Card>
    </AppShell>
  );
}
