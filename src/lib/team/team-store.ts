import type { StaffMember } from "@/lib/types/team";

const INITIAL_STAFF_MEMBERS: StaffMember[] = [
  {
    id: "staff-1",
    userId: "usr-001",
    name: "David Harrison",
    email: "david.h@peninsulamotors.com.au",
    phone: "0412 111 222",
    role: "owner",
    status: "active",
    allBranches: true,
    branches: [
      { branchId: "22222222-2222-2222-2222-222222222222", branchName: "Main Showroom (Granville)" },
      { branchId: "22222222-2222-2222-2222-222222222223", branchName: "Commercial Ute Yard (Parramatta)" },
    ],
    joinedAt: "2024-01-15",
    lastActive: "Just now",
    dealershipId: "11111111-1111-1111-1111-111111111111",
  },
  {
    id: "staff-2",
    userId: "usr-002",
    name: "Sarah Jenkins",
    email: "sarah.j@peninsulamotors.com.au",
    phone: "0423 333 444",
    role: "admin",
    status: "active",
    allBranches: true,
    branches: [
      { branchId: "22222222-2222-2222-2222-222222222222", branchName: "Main Showroom (Granville)" },
      { branchId: "22222222-2222-2222-2222-222222222223", branchName: "Commercial Ute Yard (Parramatta)" },
    ],
    joinedAt: "2024-03-01",
    lastActive: "15 mins ago",
    dealershipId: "11111111-1111-1111-1111-111111111111",
  },
  {
    id: "staff-3",
    userId: "usr-003",
    name: "Jason Miller",
    email: "jason.m@peninsulamotors.com.au",
    phone: "0434 555 666",
    role: "sales",
    status: "active",
    allBranches: false,
    branches: [
      { branchId: "22222222-2222-2222-2222-222222222222", branchName: "Main Showroom (Granville)" },
    ],
    joinedAt: "2024-06-10",
    lastActive: "2 hours ago",
    dealershipId: "11111111-1111-1111-1111-111111111111",
    maxDiscountCents: 50000,
    maxDiscountPct: 3,
    commissionRateBps: 150,
    monthlySalaryCents: 550000,
  },
  {
    id: "staff-4",
    userId: "usr-004",
    name: "Chloe Taylor",
    email: "chloe.t@peninsulamotors.com.au",
    phone: "0445 777 888",
    role: "viewer",
    status: "invited",
    allBranches: false,
    branches: [
      { branchId: "22222222-2222-2222-2222-222222222223", branchName: "Commercial Ute Yard (Parramatta)" },
    ],
    joinedAt: "2026-11-20",
    lastActive: "Invitation Pending",
    dealershipId: "11111111-1111-1111-1111-111111111111",
  },
];

const globalForTeam = globalThis as unknown as {
  globalStaffMembers?: StaffMember[];
};

if (!globalForTeam.globalStaffMembers) {
  globalForTeam.globalStaffMembers = [...INITIAL_STAFF_MEMBERS];
}

export function getGlobalStaffMembers(): StaffMember[] {
  if (!globalForTeam.globalStaffMembers) {
    globalForTeam.globalStaffMembers = [...INITIAL_STAFF_MEMBERS];
  }
  return [...globalForTeam.globalStaffMembers];
}

export function addGlobalStaffMember(member: StaffMember): void {
  if (!globalForTeam.globalStaffMembers) {
    globalForTeam.globalStaffMembers = [...INITIAL_STAFF_MEMBERS];
  }
  globalForTeam.globalStaffMembers.unshift(member);
}

export function updateGlobalStaffMemberRole(memberId: string, role: StaffMember["role"]): boolean {
  if (!globalForTeam.globalStaffMembers) {
    globalForTeam.globalStaffMembers = [...INITIAL_STAFF_MEMBERS];
  }
  const target = globalForTeam.globalStaffMembers.find((m) => m.id === memberId);
  if (!target) return false;
  target.role = role;
  return true;
}

export function updateGlobalStaffMemberStatus(memberId: string, status: StaffMember["status"]): boolean {
  if (!globalForTeam.globalStaffMembers) {
    globalForTeam.globalStaffMembers = [...INITIAL_STAFF_MEMBERS];
  }
  const target = globalForTeam.globalStaffMembers.find((m) => m.id === memberId);
  if (!target) return false;
  target.status = status;
  return true;
}

export function removeGlobalStaffMember(memberId: string): boolean {
  if (!globalForTeam.globalStaffMembers) {
    globalForTeam.globalStaffMembers = [...INITIAL_STAFF_MEMBERS];
  }
  const index = globalForTeam.globalStaffMembers.findIndex((m) => m.id === memberId);
  if (index === -1) return false;
  globalForTeam.globalStaffMembers.splice(index, 1);
  return true;
}

export function updateGlobalStaffMemberCompensation(
  memberId: string,
  updates: {
    maxDiscountCents: number;
    maxDiscountPct: number;
    commissionRateBps: number;
    monthlySalaryCents: number;
  }
): boolean {
  if (!globalForTeam.globalStaffMembers) {
    globalForTeam.globalStaffMembers = [...INITIAL_STAFF_MEMBERS];
  }
  const target = globalForTeam.globalStaffMembers.find((m) => m.id === memberId);
  if (!target) return false;
  target.maxDiscountCents = updates.maxDiscountCents;
  target.maxDiscountPct = updates.maxDiscountPct;
  target.commissionRateBps = updates.commissionRateBps;
  target.monthlySalaryCents = updates.monthlySalaryCents;
  return true;
}
