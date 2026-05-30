"use client";

import { Card, CardContent, Stack, Typography } from "@mui/material";
import type { ReactNode } from "react";

export function DataPanel({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card sx={{ overflow: "hidden" }}>
      <CardContent sx={{ p: 0 }}>
        <Stack
          direction="row"
          sx={{ px: 3, py: 2.5, borderBottom: 1, borderColor: "divider", alignItems: "center", justifyContent: "space-between" }}
        >
          <Typography variant="h3">{title}</Typography>
          {action}
        </Stack>
        {children}
      </CardContent>
    </Card>
  );
}
