export const vendors = [
  {
    id: "VND-4092",
    name: "Apex Steel Corp",
    category: "Structural",
    activeProjects: 3,
    spend: 1_245_000,
    status: "Approved",
  },
  {
    id: "VND-8821",
    name: "Volt Electric LLC",
    category: "Electrical",
    activeProjects: 5,
    spend: 450_200.5,
    status: "Approved",
  },
  {
    id: "VND-1044",
    name: "Summit HVAC",
    category: "Mechanical",
    activeProjects: 1,
    spend: 85_000,
    status: "Draft",
  },
  {
    id: "VND-2210",
    name: "Foundation First",
    category: "Concrete / Sitework",
    activeProjects: 2,
    spend: 2_100_000,
    status: "Submitted",
  },
  {
    id: "VND-5509",
    name: "Clearview Glass",
    category: "Architectural",
    activeProjects: 0,
    spend: 0,
    status: "Rejected",
  },
];

export const categories = [
  {
    code: "01-0000",
    name: "General Requirements",
    parent: "Division 01",
    status: "Active",
  },
  {
    code: "02-0000",
    name: "Existing Conditions",
    parent: "Division 02",
    status: "Active",
  },
  {
    code: "03-0000",
    name: "Concrete",
    parent: "Division 03",
    status: "Active",
  },
  {
    code: "03-3000",
    name: "Cast-in-Place Concrete",
    parent: "03-0000",
    status: "Active",
  },
  {
    code: "03-4000",
    name: "Precast Concrete",
    parent: "03-0000",
    status: "Inactive",
  },
  { code: "04-0000", name: "Masonry", parent: "Division 04", status: "Active" },
];

export const activity = [
  {
    title: "Invoice #INV-2026-089 submitted",
    detail: "Subcontractor: Apex Steel Works",
    amount: "$145,000.00",
    when: "2 hours ago",
  },
  {
    title: "Change Order CO-04 Approved",
    detail: "Foundation adjustments",
    amount: "APPROVED",
    when: "Yesterday",
  },
  {
    title: "Payment Issued",
    detail: "Vendor: City Concrete LLC",
    amount: "-$82,450.00",
    when: "May 18, 2026",
  },
  {
    title: "Budget Alert: Electrical Line Item",
    detail: "Approaching 90% utilization",
    amount: "REVIEW",
    when: "May 17, 2026",
  },
];
