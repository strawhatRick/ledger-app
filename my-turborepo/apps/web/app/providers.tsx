"use client";

import { ReactNode } from "react";
import { CssBaseline, ThemeProvider } from "@mui/material";
import { LocalizationProvider } from "@mui/x-date-pickers";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { AppStateProvider } from "./state/AppState";
import { appTheme } from "./theme/steelStoneTheme";
import { ThemeRegistry } from "./ThemeRegistry";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeRegistry>
      <ThemeProvider theme={appTheme}>
        <LocalizationProvider dateAdapter={AdapterDayjs}>
          <CssBaseline />
          <AppStateProvider>{children}</AppStateProvider>
        </LocalizationProvider>
      </ThemeProvider>
    </ThemeRegistry>
  );
}
