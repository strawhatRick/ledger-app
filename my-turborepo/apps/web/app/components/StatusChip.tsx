"use client";

import { Chip } from "@mui/material";
import { statusColor } from "../theme/steelStoneTheme";

export function StatusChip({ label }: { label: string }) {
  const color = statusColor(label);
  return (
    <Chip
      label={label}
      size="small"
      sx={{
        bgcolor: color.bg,
        color: color.color,
        borderRadius: 999,
        fontWeight: 800,
        letterSpacing: "0.04em",
        textTransform: "uppercase",
      }}
    />
  );
}
