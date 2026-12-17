"use client";

import { Construction, MailOutlined, SmsOutlined } from "@mui/icons-material";
import {
  AppBar,
  Box,
  Button,
  Card,
  CardContent,
  Container,
  Divider,
  Link,
  Stack,
  TextField,
  Toolbar,
  Typography,
} from "@mui/material";
import { useRouter } from "next/navigation";
import { FormEvent } from "react";
import { useAppState } from "../state/AppState";

export default function LoginPage() {
  const router = useRouter();
  const { signIn, notify } = useAppState();

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    signIn();
    notify("Signed in with mock UI session", "success");
    router.push("/dashboard");
  }

  return (
    <Box sx={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <AppBar color="inherit" elevation={0} sx={{ borderBottom: 1, borderColor: "divider" }}>
        <Toolbar sx={{ px: { xs: 2, md: 4 } }}>
          <Construction color="primary" sx={{ mr: 1.5 }} />
          <Typography variant="h2" color="primary" sx={{ flex: 1 }}>
            ConstructFinance
          </Typography>
          <Button>Support</Button>
        </Toolbar>
      </AppBar>
      <Container
        maxWidth="sm"
        sx={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", py: 12 }}
      >
        <Card sx={{ width: "100%", position: "relative", overflow: "hidden" }}>
          <Box sx={{ height: 4, bgcolor: "primary.main" }} />
          <CardContent sx={{ p: { xs: 3, md: 5 } }}>
            <Stack spacing={3} component="form" onSubmit={onSubmit} noValidate>
              <Box sx={{ textAlign: "center" }}>
                <Typography variant="h2">Welcome Back</Typography>
                <Typography color="text.secondary" sx={{ mt: 1 }}>
                  Access your construction finance workspace
                </Typography>
              </Box>
              <TextField label="Email Address" type="email" required fullWidth />
              <TextField label="Password" type="password" required fullWidth />
              <Box sx={{ textAlign: "right" }}>
                <Link href="mailto:support@constructfin.example?subject=Password%20reset" underline="hover">
                  Forgot password?
                </Link>
              </Box>
              <Button type="submit" variant="contained" size="large">
                Sign In
              </Button>
              <Divider>Or continue with</Divider>
              <Button variant="outlined" startIcon={<SmsOutlined />} size="large">
                Continue with WhatsApp
              </Button>
              <Button variant="outlined" startIcon={<MailOutlined color="error" />} size="large">
                Continue with Gmail
              </Button>
              <Typography sx={{ textAlign: "center" }}>
                Need an account?{" "}
                <Link href="mailto:support@constructfin.example?subject=Request%20access" underline="hover">
                  Request access
                </Link>
              </Typography>
            </Stack>
          </CardContent>
        </Card>
      </Container>
      <Stack
        component="footer"
        direction={{ xs: "column", md: "row" }}
        sx={{ p: 3, borderTop: 1, borderColor: "divider", bgcolor: "background.paper", justifyContent: "space-between", gap: 2 }}
      >
        <Typography color="secondary.dark">
          © 2026 ConstructFinance. Precision in Project Accounting.
        </Typography>
        <Stack direction="row" spacing={3} sx={{ flexWrap: "wrap" }}>
          {["Privacy Policy", "Terms of Service", "Security", "Help Center"].map((item) => (
            <Link key={item} href="mailto:support@constructfin.example" underline="hover" color="text.secondary">
              {item}
            </Link>
          ))}
        </Stack>
      </Stack>
    </Box>
  );
}
