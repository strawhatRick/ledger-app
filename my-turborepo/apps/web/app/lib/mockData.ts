import type { ApprovalRow, LedgerRow, Persona, Project, Tenant } from "./types";

export const tenants: Tenant[] = [
  { id: "guava", name: "Guava Construction Co." },
  { id: "northline", name: "Northline Builders" },
  { id: "urban", name: "Urban Habitat Projects" },
];

export const personas: Persona[] = ["Owner", "Accountant", "Site Manager", "Approver"];

export const projects: Project[] = [
  { id: "project-alpha", tenantId: "guava", name: "Project Alpha", code: "PRJ-772", budget: 12_500_000 },
  { id: "project-beta", tenantId: "guava", name: "Project Beta", code: "PRJ-811", budget: 6_400_000 },
  { id: "hudson", tenantId: "northline", name: "Hudson River Expansion", code: "PRJ-772", budget: 12_500_000 },
];

export const vendors = [
  { id: "VND-4092", name: "Apex Steel Corp", category: "Structural", activeProjects: 3, spend: 1_245_000, status: "Approved" },
  { id: "VND-8821", name: "Volt Electric LLC", category: "Electrical", activeProjects: 5, spend: 450_200.5, status: "Approved" },
  { id: "VND-1044", name: "Summit HVAC", category: "Mechanical", activeProjects: 1, spend: 85_000, status: "Draft" },
  { id: "VND-2210", name: "Foundation First", category: "Concrete / Sitework", activeProjects: 2, spend: 2_100_000, status: "Submitted" },
  { id: "VND-5509", name: "Clearview Glass", category: "Architectural", activeProjects: 0, spend: 0, status: "Rejected" },
];

export const categories = [
  { code: "01-0000", name: "General Requirements", parent: "Division 01", status: "Active" },
  { code: "02-0000", name: "Existing Conditions", parent: "Division 02", status: "Active" },
  { code: "03-0000", name: "Concrete", parent: "Division 03", status: "Active" },
  { code: "03-3000", name: "Cast-in-Place Concrete", parent: "03-0000", status: "Active" },
  { code: "03-4000", name: "Precast Concrete", parent: "03-0000", status: "Inactive" },
  { code: "04-0000", name: "Masonry", parent: "Division 04", status: "Active" },
];

export const users = [
  { name: "Sarah Jenkins", email: "s.jenkins@constructfin.com", access: "Global (All Projects)", persona: "Administrator" },
  { name: "Michael Chang", email: "m.chang@buildcorp.co", access: "Project Alpha, Site B", persona: "Project Manager" },
  { name: "Elena Rodriguez", email: "elena.r@finance-external.net", access: "Ledger Only (Read)", persona: "Auditor" },
  { name: "David Kim", email: "dkim@constructfin.com", access: "Project Beta", persona: "Field Agent" },
];

export const ledgerRows: LedgerRow[] = [
  { id: "LED-1001", date: "2026-05-14", project: "Project Alpha", vendor: "Acme Steel Co.", category: "Structural", entryType: "EXPENSE", costType: "Material", amount: -45_000, status: "APPROVED" },
  { id: "LED-1002", date: "2026-05-13", project: "Project Alpha", vendor: "City Bank (Draw 3)", category: "Funding", entryType: "INCOME", costType: "Other", amount: 250_000, status: "APPROVED" },
  { id: "LED-1003", date: "2026-05-12", project: "Project Alpha", vendor: "BuildIt Concrete", category: "Foundation", entryType: "EXPENSE", costType: "Material", amount: -12_500, status: "APPROVED" },
  { id: "LED-1004", date: "2026-05-10", project: "Project Alpha", vendor: "Local Union 104", category: "Site Prep", entryType: "EXPENSE", costType: "Labor", amount: -8_240, status: "APPROVED" },
];

export const approvalRows: ApprovalRow[] = [
  { id: "REQ-2026-089", submitter: "J. Doe", role: "Site Manager", project: "Tower B Foundation", category: "Concrete & Rebar", vendor: "Vulcan Materials Co.", amount: 145_200, risk: "High Value", status: "SUBMITTED", notes: "Accelerated pour schedule requires bulk ready-mix and #6 rebar for sector 4." },
  { id: "REQ-2026-104", submitter: "M. Smith", role: "Procurement", project: "HVAC Phase 1", category: "Equipment", vendor: "Trane Technologies", amount: 32_450.5, risk: "Standard", status: "SUBMITTED", notes: "Replacement air handlers for level 7." },
  { id: "REQ-2026-118", submitter: "A. Khan", role: "Project Eng.", project: "Site Prep West", category: "Earthwork", vendor: "CAT Equipment Rental", amount: 18_900, risk: "Standard", status: "SUBMITTED", notes: "Rental extension for grading equipment." },
];

export const activity = [
  { title: "Invoice #INV-2026-089 submitted", detail: "Subcontractor: Apex Steel Works", amount: "$145,000.00", when: "2 hours ago" },
  { title: "Change Order CO-04 Approved", detail: "Foundation adjustments", amount: "APPROVED", when: "Yesterday" },
  { title: "Payment Issued", detail: "Vendor: City Concrete LLC", amount: "-$82,450.00", when: "May 18, 2026" },
  { title: "Budget Alert: Electrical Line Item", detail: "Approaching 90% utilization", amount: "REVIEW", when: "May 17, 2026" },
];
