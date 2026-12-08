export type StaffRole = "owner" | "admin" | "manager" | "sales" | "viewer";
export type StaffStatus = "active" | "invited" | "suspended";

export interface StaffBranchAccess {
  branchId: string;
  branchName: string;
}

export interface StaffMember {
  id: string;
  userId: string;
  name: string;
  email: string;
  phone: string;
  role: StaffRole;
  status: StaffStatus;
  allBranches: boolean;
  branches: StaffBranchAccess[];
  joinedAt: string;
  lastActive: string;
  dealershipId: string;
  maxDiscountCents?: number;
  maxDiscountPct?: number;
  commissionRateBps?: number;
  monthlySalaryCents?: number;
}

export interface RolePermissionDefinition {
  role: StaffRole;
  title: string;
  description: string;
  badgeColor: string;
  canManageInventory: boolean;
  canViewFinancials: boolean;
  canManageLeads: boolean;
  canManageTeam: boolean;
  canManageBilling: boolean;
}

export const ROLE_PERMISSIONS: Record<StaffRole, RolePermissionDefinition> = {
  owner: {
    role: "owner",
    title: "Dealership Owner / Principal",
    description: "Full control over all branches, billing, banking, staff invitations, and inventory.",
    badgeColor: "bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border-purple-300",
    canManageInventory: true,
    canViewFinancials: true,
    canManageLeads: true,
    canManageTeam: true,
    canManageBilling: true,
  },
  admin: {
    role: "admin",
    title: "General Manager / Admin",
    description: "Can manage stock, staff, compliance forms, and CRM. Cannot modify primary billing owner.",
    badgeColor: "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border-blue-300",
    canManageInventory: true,
    canViewFinancials: true,
    canManageLeads: true,
    canManageTeam: true,
    canManageBilling: false,
  },
  manager: {
    role: "manager",
    title: "Branch / Yard Manager",
    description: "Branch-scoped inventory management, deals book review, and lead assignments.",
    badgeColor: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300",
    canManageInventory: true,
    canViewFinancials: true,
    canManageLeads: true,
    canManageTeam: false,
    canManageBilling: false,
  },
  sales: {
    role: "sales",
    title: "Sales Representative",
    description: "Can view public vehicle catalog, manage personal CRM leads, and log customer activities.",
    badgeColor: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300",
    canManageInventory: false,
    canViewFinancials: false,
    canManageLeads: true,
    canManageTeam: false,
    canManageBilling: false,
  },
  viewer: {
    role: "viewer",
    title: "Auditor / Accountant (Viewer)",
    description: "Read-only access to statutory compliance records and inventory reports.",
    badgeColor: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-300",
    canManageInventory: false,
    canViewFinancials: false,
    canManageLeads: false,
    canManageTeam: false,
    canManageBilling: false,
  },
};
