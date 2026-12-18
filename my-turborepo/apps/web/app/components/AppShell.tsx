"use client";

import {
  AccountBalance,
  AccountBalanceWallet,
  Assessment,
  Category,
  Dashboard,
  EditNote,
  Engineering,
  FactCheck,
  Group,
  HelpOutlined,
  Menu as MenuIcon,
  NotificationsNone,
  Payments,
  Inventory2,
  Search,
  Settings,
} from "@mui/icons-material";
import {
  AppBar,
  Avatar,
  Button,
  Box,
  Divider,
  Drawer,
  FormControl,
  IconButton,
  InputAdornment,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  MenuItem,
  Select,
  Stack,
  TextField,
  Toolbar,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ReactNode, useState } from "react";
import { useAppState } from "../state/AppState";
import { steelStone } from "../theme/steelStoneTheme";

const drawerWidth = 256;

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: <Dashboard /> },
  {
    href: "/customers/payments",
    label: "Customer Payments",
    icon: <AccountBalanceWallet />,
  },
  { href: "/entries/new", label: "Entries", icon: <EditNote /> },
  { href: "/approvals", label: "Approvals", icon: <FactCheck /> },
  { href: "/ledger", label: "Ledger", icon: <AccountBalance /> },
  { href: "/reports", label: "Reports", icon: <Assessment /> },
  { href: "/vendors", label: "Vendors", icon: <Engineering /> },
  { href: "/vendors/payments", label: "Vendor Payments", icon: <Payments /> },
  { href: "/stock", label: "Stock", icon: <Inventory2 /> },
  { href: "/categories", label: "Categories", icon: <Category /> },
  { href: "/admin/users", label: "Users & Roles", icon: <Group /> },
];

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const {
    tenantId,
    projectId,
    persona,
    setTenantId,
    setProjectId,
    tenants,
    projects,
    allowed,
    signOut,
  } = useAppState();

  return (
    <Stack sx={{ height: "100%", bgcolor: steelStone.surfaceContainerLow }}>
      <Stack
        direction="row"
        spacing={1.5}
        sx={{ px: 2.5, py: 3, alignItems: "center" }}
      >
        <Avatar sx={{ bgcolor: "primary.main", fontWeight: 900 }}>CF</Avatar>
        <Box>
          <Typography variant="h3" color="primary" sx={{ lineHeight: 1 }}>
            ConstructFin
          </Typography>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ fontWeight: 800 }}
          >
            Project Finance
          </Typography>
        </Box>
      </Stack>
      <Stack
        spacing={1}
        sx={{ px: 2, pb: 2, display: { xs: "flex", lg: "none" } }}
      >
        <Typography
          variant="overline"
          color="text.secondary"
          sx={{ fontWeight: 800 }}
        >
          Workspace context
        </Typography>
        <FormControl size="small" fullWidth>
          <Select
            aria-label="Project"
            value={projectId}
            onChange={(event) => setProjectId(event.target.value)}
          >
            {projects.map((project) => (
              <MenuItem key={project.id} value={project.id}>
                {project.name}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl size="small" fullWidth>
          <Select
            aria-label="Company"
            value={tenantId}
            onChange={(event) => setTenantId(event.target.value)}
          >
            {tenants.map((tenant) => (
              <MenuItem key={tenant.id} value={tenant.id}>
                {tenant.name}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <Typography>{persona}</Typography>
      </Stack>
      <List sx={{ px: 1.5, flex: 1 }}>
        {navItems
          .filter((item) => allowed(item.href))
          .map((item) => {
            const selected = pathname === item.href;
            return (
              <ListItemButton
                key={item.href}
                component={Link}
                href={item.href}
                selected={selected}
                onClick={onNavigate}
                sx={{
                  borderRadius: 2,
                  mb: 0.5,
                  "&.Mui-selected": {
                    bgcolor:
                      item.href === "/vendors" || item.href === "/categories"
                        ? "secondary.main"
                        : "primary.main",
                    color:
                      item.href === "/vendors" || item.href === "/categories"
                        ? "secondary.contrastText"
                        : "primary.contrastText",
                  },
                  "&.Mui-selected .MuiListItemIcon-root": { color: "inherit" },
                }}
              >
                <ListItemIcon sx={{ minWidth: 40 }}>{item.icon}</ListItemIcon>
                <ListItemText primary={item.label} />
              </ListItemButton>
            );
          })}
      </List>
      <Divider />
      <List sx={{ px: 1.5, py: 2 }}>
        <ListItemButton
          component={Link}
          href="/settings"
          sx={{ borderRadius: 2 }}
        >
          <ListItemIcon sx={{ minWidth: 40 }}>
            <Settings />
          </ListItemIcon>
          <ListItemText primary="Settings" />
        </ListItemButton>
        <Button fullWidth onClick={signOut}>
          Sign out
        </Button>
      </List>
    </Stack>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const mobile = useMediaQuery(theme.breakpoints.down("md"));
  const [open, setOpen] = useState(false);
  const {
    tenantId,
    projectId,
    persona,
    setTenantId,
    setProjectId,
    tenants,
    projects,
    user,
    activeTenantName,
    activeProjectName,
  } = useAppState();

  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "flex",
        bgcolor: "background.default",
      }}
    >
      <AppBar
        position="fixed"
        color="inherit"
        elevation={0}
        sx={{
          borderBottom: 1,
          borderColor: "divider",
          bgcolor: steelStone.surfaceContainerHighest,
          zIndex: theme.zIndex.drawer + 1,
        }}
      >
        <Toolbar sx={{ gap: 2 }}>
          {mobile ? (
            <IconButton aria-label="Navigation" onClick={() => setOpen(true)}>
              <MenuIcon />
            </IconButton>
          ) : null}
          <TextField
            placeholder="Search projects, ledgers, vendors..."
            aria-label="Global search"
            sx={{ flex: 1, minWidth: 0, width: { md: 420 }, maxWidth: 520 }}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <Search />
                  </InputAdornment>
                ),
              },
            }}
          />
          <Box sx={{ flex: 1 }} />
          <Stack
            direction="row"
            spacing={1.5}
            sx={{ display: { xs: "none", lg: "flex" }, alignItems: "center" }}
          >
            <FormControl size="small" sx={{ minWidth: 190 }}>
              <Select
                value={projectId}
                onChange={(event) => setProjectId(event.target.value)}
              >
                {projects.map((project) => (
                  <MenuItem key={project.id} value={project.id}>
                    {project.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <FormControl size="small" sx={{ minWidth: 210 }}>
              <Select
                value={tenantId}
                onChange={(event) => setTenantId(event.target.value)}
              >
                {tenants.map((tenant) => (
                  <MenuItem key={tenant.id} value={tenant.id}>
                    {tenant.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <Typography sx={{ fontWeight: 700 }}>{persona}</Typography>
          </Stack>
          <IconButton aria-label="Notifications">
            <NotificationsNone />
          </IconButton>
          <IconButton aria-label="Help">
            <HelpOutlined />
          </IconButton>
          <Avatar sx={{ bgcolor: "primary.main", width: 34, height: 34 }}>
            {user.name.slice(0, 1)}
          </Avatar>
        </Toolbar>
      </AppBar>

      <Drawer
        variant={mobile ? "temporary" : "permanent"}
        open={mobile ? open : true}
        onClose={() => setOpen(false)}
        sx={{
          width: mobile ? 0 : drawerWidth,
          flexShrink: 0,
          "& .MuiDrawer-paper": {
            width: drawerWidth,
            borderRight: 1,
            borderColor: "divider",
            mt: mobile ? 0 : "64px",
            height: mobile ? "100%" : "calc(100% - 64px)",
          },
        }}
      >
        <Sidebar onNavigate={() => setOpen(false)} />
      </Drawer>

      <Box
        component="main"
        sx={{
          flex: 1,
          minWidth: 0,
          pt: "64px",
        }}
      >
        <Box
          sx={{
            px: { xs: 2, md: 4 },
            py: { xs: 2, md: 4 },
            maxWidth: 1440,
            mx: "auto",
          }}
        >
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ fontWeight: 800 }}
          >
            {activeTenantName} / {activeProjectName} / {persona}
          </Typography>
          {children}
        </Box>
      </Box>
    </Box>
  );
}
