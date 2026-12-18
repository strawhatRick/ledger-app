"use client";
import { Box, Stack, Card, Typography, Button } from "@mui/material";
import { Construction } from "@mui/icons-material";
import { LoginMethods } from "../components/LoginMethods";
import { useSession } from "../state/AppState";
export default function LoginPage() {
  const session = useSession();
  return (
    <Stack
      sx={{
        minHeight: "100dvh",
        background: "linear-gradient(145deg,#e8eff8,#f8faff 65%)",
      }}
    >
      <Stack
        direction="row"
        spacing={1}
        sx={{
          alignItems: "center",
          color: "primary.main",
          px: 3,
          py: 2,
          borderBottom: 1,
          borderColor: "divider",
        }}
      >
        <Construction />
        <Typography variant="h3">ConstructFin</Typography>
      </Stack>
      <Box
        component="main"
        sx={{ display: "grid", placeItems: "center", flex: 1, p: 2 }}
      >
        <Card
          sx={{
            width: "100%",
            maxWidth: 450,
            p: { xs: 3, sm: 5 },
            borderTop: "4px solid",
            borderTopColor: "primary.main",
          }}
        >
          <Stack spacing={3}>
            <Box>
              <Typography variant="h1" sx={{ fontSize: 32 }}>
                Welcome back
              </Typography>
              <Typography color="text.secondary" sx={{ mt: 1 }}>
                Sign in to your construction finance workspace.
              </Typography>
            </Box>
            {session.user && (
              <Button href="/" variant="outlined">
                Continue as {session.user.name}
              </Button>
            )}
            <LoginMethods session={session} />
            <Typography variant="body2" color="text.secondary">
              New here? Request a private invitation from your company Owner.
            </Typography>
          </Stack>
        </Card>
      </Box>
    </Stack>
  );
}
