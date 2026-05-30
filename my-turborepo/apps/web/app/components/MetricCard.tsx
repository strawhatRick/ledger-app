"use client";

import { Card, CardContent, Stack, Typography } from "@mui/material";
import type { ReactNode } from "react";

export function MetricCard({
  label,
  value,
  helper,
  icon,
  inverse = false,
}: {
  label: string;
  value: string;
  helper?: ReactNode;
  icon?: ReactNode;
  inverse?: boolean;
}) {
  return (
    <Card
      sx={{
        height: "100%",
        bgcolor: inverse ? "primary.main" : "background.paper",
        color: inverse ? "primary.contrastText" : "text.primary",
      }}
    >
      <CardContent>
        <Stack direction="row" spacing={2} sx={{ justifyContent: "space-between", alignItems: "flex-start" }}>
          <Typography color={inverse ? "primary.100" : "text.secondary"} sx={{ fontWeight: 600 }}>
            {label}
          </Typography>
          {icon}
        </Stack>
        <Typography
          sx={{
            mt: 4,
            fontFamily: "var(--font-geist-mono)",
            fontSize: { xs: 32, md: 42 },
            fontWeight: 800,
            lineHeight: 1.1,
          }}
        >
          {value}
        </Typography>
        {helper ? (
          <Typography sx={{ mt: 1.5 }} color={inverse ? "primary.100" : "text.secondary"}>
            {helper}
          </Typography>
        ) : null}
      </CardContent>
    </Card>
  );
}
