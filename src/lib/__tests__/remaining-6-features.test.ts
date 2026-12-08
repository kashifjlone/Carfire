import { describe, expect, it } from "vitest";
import { buildCashFlowEntries, exportCashFlowCsv } from "@/lib/accounting/cash-flow";
import { getMaintenanceState, setMaintenanceModeAction } from "@/lib/super-admin/maintenance";
import {
  listPlatformQuotesAction,
  recordInboundQuoteSubmission,
  updatePlatformQuoteStatusAction,
} from "@/lib/super-admin/quotes";
import { listTenantMessages, logOutboundMessage } from "@/lib/crm/message-log";
import { SAMPLE_VEHICLE_SALES } from "@/lib/accounting/data";

describe("Unified Cash Flow Ledger & CSV Export", () => {
  it("computes running balance across sales, deposits, expenses, and paid commissions", () => {
    const summary = buildCashFlowEntries({
      sales: SAMPLE_VEHICLE_SALES.slice(0, 1), // 2699000 - 600000 = 2099000
      deposits: [
        {
          id: "dep-1",
          vehicleId: null,
          stockNumber: "S1038",
          buyerName: "Liam",
          buyerPhone: "0412000111",
          amountCents: 100_000,
          status: "held",
          aclSnapshot: {
            totalPriceCents: 2_699_000,
            egcPriceCents: null,
            ppsrStatus: "clear",
            warrantyClass: "nsw_standard",
            capturedAt: "2026-12-01T00:00:00Z",
          },
          createdAt: "2026-12-01T00:00:00Z",
        },
      ],
      expenses: [
        {
          id: "exp-1",
          category: "detailing",
          description: "Full Cut & Polish",
          amountCents: 35_000,
          expenseDate: "2026-12-02",
        },
      ],
      commissions: [
        {
          id: "c-1",
          stockNumber: "S1038",
          salespersonName: "Jason Miller",
          grossMarginCents: 549_000,
          commissionRatePct: 10,
          commissionCents: 54_900,
          status: "paid",
          createdAt: "2026-12-03T00:00:00Z",
        },
      ],
    });

    expect(summary.totalInflowCents).toBe(2_199_000);
    expect(summary.totalOutflowCents).toBe(89_900);
    expect(summary.netCashFlowCents).toBe(2_109_100);
    expect(summary.entries[summary.entries.length - 1].runningBalanceCents).toBe(2_109_100);

    const csv = exportCashFlowCsv(summary.entries);
    expect(csv).toContain("Date,Type,Description,Reference,Inflow (AUD),Outflow (AUD),Running Balance (AUD)");
    expect(csv).toContain("Full Cut & Polish");
  });
});

describe("Super Admin Maintenance Mode & Inbound Quotes CRM", () => {
  it("toggles maintenance mode state cleanly", async () => {
    const onRes = await setMaintenanceModeAction({
      enabled: true,
      message: "Database upgrade in progress",
    });
    expect(onRes.success).toBe(true);
    expect((await getMaintenanceState()).enabled).toBe(true);

    const offRes = await setMaintenanceModeAction({ enabled: false });
    expect(offRes.success).toBe(true);
    expect((await getMaintenanceState()).enabled).toBe(false);
  });

  it("records inbound dealer quote and updates workflow status", async () => {
    const created = await recordInboundQuoteSubmission({
      dealershipName: "Harbour Auto Sales",
      contactName: "Samir Patel",
      email: "samir@harbourauto.com.au",
      phone: "0412 111 999",
      state: "NSW",
      stockSize: "51-100",
      notes: "Interested in Growth plan",
    });

    const list = await listPlatformQuotesAction();
    expect(list.some((q) => q.id === created.id)).toBe(true);

    const updated = await updatePlatformQuoteStatusAction({
      id: created.id,
      status: "converted",
    });
    expect(updated.success).toBe(true);
    const refreshed = (await listPlatformQuotesAction()).find((q) => q.id === created.id);
    expect(refreshed?.status).toBe("converted");
  });
});

describe("Centralized Tenant Message History Log", () => {
  it("isolates logged messages per dealershipId", () => {
    logOutboundMessage({
      dealershipId: "tenant-alpha",
      channel: "whatsapp",
      recipientName: "Alex",
      recipientAddress: "0411 222 333",
      subjectOrVehicle: "2023 Mazda CX-5",
      body: "Quote link sent",
      status: "sent",
    });

    const alphaMsgs = listTenantMessages("tenant-alpha");
    const betaMsgs = listTenantMessages("tenant-beta");

    expect(alphaMsgs.length).toBeGreaterThanOrEqual(1);
    expect(alphaMsgs[0].recipientName).toBe("Alex");
    expect(betaMsgs.length).toBe(0);
  });
});
