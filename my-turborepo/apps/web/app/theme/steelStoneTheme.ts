"use client";

import { createTheme } from "@mui/material/styles";

export const steelStone = {
  surface: "#f8f9ff",
  surfaceContainerLowest: "#ffffff",
  surfaceContainerLow: "#eff4ff",
  surfaceContainer: "#e6eeff",
  surfaceContainerHigh: "#dee9fc",
  surfaceContainerHighest: "#d9e3f6",
  onSurface: "#121c2a",
  onSurfaceVariant: "#42474d",
  outline: "#73777d",
  outlineVariant: "#c3c7cd",
  primary: "#26445d",
  primaryContainer: "#3e5c76",
  onPrimary: "#ffffff",
  onPrimaryContainer: "#b5d4f2",
  secondary: "#904d00",
  secondaryContainer: "#fe932c",
  error: "#ba1a1a",
  errorContainer: "#ffdad6",
  approved: "#059669",
  submitted: "#fe932c",
  draft: "#d9e3f6",
  rejected: "#ba1a1a",
};

export const appTheme = createTheme({
  cssVariables: true,
  palette: {
    mode: "light",
    background: {
      default: steelStone.surface,
      paper: steelStone.surfaceContainerLowest,
    },
    primary: {
      main: steelStone.primary,
      dark: "#1a2f42",
      contrastText: steelStone.onPrimary,
    },
    secondary: {
      main: steelStone.secondaryContainer,
      dark: steelStone.secondary,
      contrastText: "#2f1500",
    },
    error: {
      main: steelStone.error,
      light: steelStone.errorContainer,
    },
    text: {
      primary: steelStone.onSurface,
      secondary: steelStone.onSurfaceVariant,
    },
    divider: steelStone.outlineVariant,
  },
  typography: {
    fontFamily: "var(--font-geist-sans), Inter, sans-serif",
    h1: { fontSize: 48, lineHeight: 1.2, fontWeight: 700, letterSpacing: "-0.02em" },
    h2: { fontSize: 32, lineHeight: 1.3, fontWeight: 700 },
    h3: { fontSize: 24, lineHeight: 1.4, fontWeight: 700 },
    body1: { fontSize: 16, lineHeight: 1.6 },
    body2: { fontSize: 14, lineHeight: 1.5 },
    button: { textTransform: "none", fontWeight: 700 },
  },
  shape: {
    borderRadius: 8,
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          background: steelStone.surface,
          color: steelStone.onSurface,
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          border: `1px solid ${steelStone.outlineVariant}`,
          boxShadow: "0 10px 24px rgba(18, 28, 42, 0.06)",
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: {
          minHeight: 40,
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        head: {
          background: steelStone.surfaceContainerHighest,
          color: steelStone.onSurfaceVariant,
          fontWeight: 700,
          letterSpacing: "0.05em",
          textTransform: "uppercase",
          fontSize: 12,
        },
      },
    },
    MuiTextField: {
      defaultProps: {
        size: "small",
      },
    },
    MuiSelect: {
      defaultProps: {
        size: "small",
      },
    },
  },
});

export function statusColor(status: string) {
  switch (status.toUpperCase()) {
    case "APPROVED":
    case "ACTIVE":
    case "UNDER":
      return { bg: steelStone.approved, color: "#ffffff" };
    case "SUBMITTED":
    case "PENDING":
    case "REVIEW":
      return { bg: steelStone.submitted, color: "#2f1500" };
    case "REJECTED":
    case "OVER":
    case "HIGH VALUE":
      return { bg: steelStone.rejected, color: "#ffffff" };
    case "STANDARD":
    case "DRAFT":
      return { bg: steelStone.draft, color: steelStone.onSurface };
    case "INCOME":
      return { bg: steelStone.primaryContainer, color: steelStone.onPrimary };
    case "EXPENSE":
      return { bg: steelStone.surfaceContainer, color: steelStone.onSurface };
    default:
      return { bg: steelStone.draft, color: steelStone.onSurface };
  }
}
