export const ACTIVE_BRANCH_COOKIE = "carfire_active_branch";

export interface DealershipBranch {
  id: string;
  dealershipId: string;
  name: string;
  address: string;
  suburb: string;
  state: "NSW" | "VIC" | "QLD" | "SA" | "WA" | "TAS" | "ACT" | "NT";
  postcode: string;
  phone: string;
  licenceNumber: string;
  isActive: boolean;
  deletedAt?: string | null;
  deletedReason?: string | null;
  createdAt: string;
}

const DEFAULT_DEALER_ID = "11111111-1111-1111-1111-111111111111";

const INITIAL_BRANCHES: DealershipBranch[] = [
  {
    id: "22222222-2222-2222-2222-222222222222",
    dealershipId: DEFAULT_DEALER_ID,
    name: "Main Showroom (Granville)",
    address: "184 Parramatta Rd",
    suburb: "Granville",
    state: "NSW",
    postcode: "2142",
    phone: "(02) 9876 5432",
    licenceNumber: "MD #089123",
    isActive: true,
    createdAt: "2024-01-15T00:00:00Z",
  },
  {
    id: "22222222-2222-2222-2222-222222222223",
    dealershipId: DEFAULT_DEALER_ID,
    name: "Commercial Ute Yard (Parramatta)",
    address: "88 Church St",
    suburb: "Parramatta",
    state: "NSW",
    postcode: "2150",
    phone: "(02) 9876 5499",
    licenceNumber: "MD #089124",
    isActive: true,
    createdAt: "2024-04-10T00:00:00Z",
  },
];

const globalForBranches = globalThis as unknown as {
  globalBranches?: DealershipBranch[];
};

export function getGlobalBranches(dealershipId: string): DealershipBranch[] {
  if (!globalForBranches.globalBranches) {
    globalForBranches.globalBranches = [...INITIAL_BRANCHES];
  }
  return globalForBranches.globalBranches.filter((b) => b.dealershipId === dealershipId);
}

export function addGlobalBranch(branch: DealershipBranch): void {
  if (!globalForBranches.globalBranches) {
    globalForBranches.globalBranches = [...INITIAL_BRANCHES];
  }
  globalForBranches.globalBranches.push(branch);
}

export function updateGlobalBranch(
  branchId: string,
  dealershipId: string,
  updates: Partial<DealershipBranch>
): boolean {
  if (!globalForBranches.globalBranches) {
    globalForBranches.globalBranches = [...INITIAL_BRANCHES];
  }
  const target = globalForBranches.globalBranches.find(
    (b) => b.id === branchId && b.dealershipId === dealershipId
  );
  if (!target) return false;
  Object.assign(target, updates);
  return true;
}
