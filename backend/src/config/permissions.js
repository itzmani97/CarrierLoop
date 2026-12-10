export const permissionCatalog = [
  {
    group: "Dashboard",
    permissions: [
      { code: "dashboard.view", label: "View Dashboard", description: "Access dashboard summaries and operational snapshots." }
    ]
  },
  {
    group: "Loads",
    permissions: [
      { code: "loads.view", label: "View Loads", description: "Open and search load records." },
      { code: "loads.manage", label: "Manage Loads", description: "Create, update, assign, and stage loads." },
      { code: "loads.delete", label: "Delete Loads", description: "Delete load records." },
      { code: "loads.view-financials", label: "View Load Financials", description: "View broker rates, revenues, and currencies of loads." }
    ]
  },
  {
    group: "Fleet",
    permissions: [
      { code: "fleet.view", label: "View Fleet", description: "View trucks, trailers, and drivers." },
      { code: "fleet.manage", label: "Manage Fleet", description: "Create and update fleet records." },
      { code: "fleet.delete", label: "Delete Fleet", description: "Delete fleet records." }
    ]
  },
  {
    group: "Maintenance",
    permissions: [
      { code: "maintenance.view", label: "View Maintenance", description: "View maintenance records." },
      { code: "maintenance.manage", label: "Manage Maintenance", description: "Create and update maintenance records." },
      { code: "maintenance.delete", label: "Delete Maintenance", description: "Delete maintenance records." }
    ]
  },
  {
    group: "Invoices",
    permissions: [
      { code: "invoices.view", label: "View Invoices", description: "View invoice history and statuses." },
      { code: "invoices.manage", label: "Manage Invoices", description: "Create and update invoices." },
      { code: "invoices.delete", label: "Delete Invoices", description: "Delete invoice records." }
    ]
  },
  {
    group: "Reports",
    permissions: [
      { code: "reports.view", label: "View Reports", description: "Preview reports and stats." },
      { code: "reports.export", label: "Export Reports", description: "Generate report PDFs." }
    ]
  },
  {
    group: "Monitoring",
    permissions: [
      { code: "risk.view", label: "View Risk", description: "Access risk monitoring." },
      { code: "tracking.manage", label: "Manage Tracking", description: "Add check-ins and tracking updates." },
      { code: "profitability.view", label: "View Profitability", description: "View profitability calculations." },
      { code: "profitability.manage", label: "Manage Profitability", description: "Update profitability settings and calculations." }
    ]
  },
  {
    group: "Communication",
    permissions: [
      { code: "chat.view", label: "View Chat", description: "Open internal chat channels." },
      { code: "chat.send", label: "Send Chat Messages", description: "Post chat messages." },
      { code: "communications.view", label: "View Communications", description: "View communication logs." },
      { code: "communications.manage", label: "Manage Communications", description: "Create, update, and delete communication logs." }
    ]
  },
  {
    group: "Documents",
    permissions: [
      { code: "extraction.use", label: "Use Extraction", description: "Run document extraction and OCR workflows." }
    ]
  },
  {
    group: "Accounting",
    permissions: [
      { code: "accounting.view", label: "View Accounting", description: "View payments, payables, and financial summaries." },
      { code: "accounting.manage", label: "Manage Accounting", description: "Create and manage payments, payables, and bank accounts." },
      { code: "accounting.delete", label: "Delete Accounting Records", description: "Delete payment and payable records." }
    ]
  },
  {
    group: "Activity Logs",
    permissions: [
      { code: "activity.view", label: "View Activity Logs", description: "View the system-wide activity log timeline." }
    ]
  },
  {
    group: "Admin",
    permissions: [
      { code: "users.manage", label: "Manage Users", description: "Manage users, roles, and permissions." }
    ]
  }
];

export const allPermissionCodes = permissionCatalog.flatMap((group) => group.permissions.map((permission) => permission.code));

export const defaultRoles = [
  { code: "admin", name: "Admin", description: "Full system access." },
  { code: "dispatcher", name: "Dispatcher", description: "Dispatch operations and reporting access." },
  { code: "accounting", name: "Accounting", description: "Invoice and report focused access." },
  { code: "safety", name: "Safety", description: "Fleet, maintenance, and monitoring access." },
  { code: "viewer", name: "Viewer", description: "Read-only operational visibility." }
];

export const defaultRolePermissions = {
  admin: allPermissionCodes,
  dispatcher: [
    "dashboard.view",
    "loads.view",
    "loads.manage",
    "loads.view-financials",
    "fleet.view",
    "fleet.manage",
    "maintenance.view",
    "maintenance.manage",
    "invoices.view",
    "invoices.manage",
    "reports.view",
    "reports.export",
    "risk.view",
    "tracking.manage",
    "profitability.view",
    "chat.view",
    "chat.send",
    "communications.view",
    "communications.manage",
    "extraction.use",
    "activity.view"
  ],
  accounting: [
    "dashboard.view",
    "loads.view",
    "loads.view-financials",
    "invoices.view",
    "invoices.manage",
    "reports.view",
    "reports.export",
    "accounting.view",
    "accounting.manage",
    "accounting.delete"
  ],
  safety: [
    "dashboard.view",
    "loads.view",
    "fleet.view",
    "maintenance.view",
    "maintenance.manage",
    "reports.view",
    "risk.view",
    "tracking.manage"
  ],
  viewer: [
    "dashboard.view",
    "loads.view",
    "fleet.view",
    "maintenance.view",
    "invoices.view",
    "reports.view",
    "risk.view",
    "chat.view"
  ]
};
