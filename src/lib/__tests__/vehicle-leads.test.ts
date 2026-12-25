import { describe, it, expect } from "vitest";
import { SAMPLE_VEHICLES } from "@/lib/inventory/mock-data";
import type { LeadItem } from "@/components/admin/LeadsKanban";
import {
  classifyVehicleLead,
  extractOfferAmount,
  filterClassifiedLeads,
  groupLeadsByVehicle,
} from "@/lib/inventory/vehicle-leads";

describe("Vehicle Leads Received classification & grouping", () => {
  it("extracts structured buyer offer and counter-offer amounts in AUD cents", () => {
    expect(
      extractOfferAmount(
        "BUYER OFFER: $32,500 Drive Away (Advertised: $34,990) • 2021 Toyota RAV4"
      )
    ).toEqual({
      formatted: "$32,500",
      cents: 3250000,
    });

    expect(extractOfferAmount("Buyer offered $29,990 subject to inspection")).toEqual({
      formatted: "$29,990",
      cents: 2999000,
    });

    expect(extractOfferAmount("Counter-offer of $33,200 sent to customer")).toEqual({
      formatted: "$33,200",
      cents: 3320000,
    });

    expect(extractOfferAmount("Is this vehicle still available on Saturday?")).toBeNull();
  });

  it("classifies general enquiries, offers, negotiations, test drives, trade-ins, and finance leads", () => {
    const generalLead: LeadItem = {
      id: "l-gen",
      name: "Sam Patel",
      email: "sam@example.com",
      phone: "0412000111",
      vehicleId: "v-1",
      source: "Website Enquiry",
      stage: "new",
      createdAt: "2026-12-24T10:00:00.000Z",
      message: "Does this RAV4 have full logbook history?",
    };

    const offerLead: LeadItem = {
      id: "l-offer",
      name: "Claire Nguyen",
      email: "claire@example.com",
      phone: "0412000222",
      vehicleId: "v-1",
      source: "Online Offer",
      stage: "negotiating",
      createdAt: "2026-12-25T09:00:00.000Z",
      message: "BUYER OFFER: $33,000 Drive Away (Advertised: $34,990)",
      latestNote: "Buyer countered at $33,750 if ready before Friday",
    };

    const tradeInLead: LeadItem = {
      id: "l-trade",
      name: "Marcus Vance",
      email: "marcus@example.com",
      phone: "0412000333",
      vehicleId: "v-1",
      source: "Trade-In Request",
      stage: "contacted",
      createdAt: "2026-12-23T08:00:00.000Z",
      message: "Trading in 2016 Mazda 3",
    };

    const classifiedGeneral = classifyVehicleLead(generalLead);
    expect(classifiedGeneral.inquiryType).toBe("general_enquiry");
    expect(classifiedGeneral.hasOffer).toBe(false);
    expect(classifiedGeneral.isNegotiating).toBe(false);

    const classifiedOffer = classifyVehicleLead(offerLead);
    expect(classifiedOffer.inquiryType).toBe("offer");
    expect(classifiedOffer.hasOffer).toBe(true);
    expect(classifiedOffer.isNegotiating).toBe(true);
    expect(classifiedOffer.offer).toEqual({ formatted: "$33,750", cents: 3375000 });

    const classifiedTradeIn = classifyVehicleLead(tradeInLead);
    expect(classifiedTradeIn.inquiryType).toBe("trade_in");
    expect(classifiedTradeIn.hasOffer).toBe(false);
    expect(classifiedTradeIn.isNegotiating).toBe(false);
  });

  it("groups leads by vehicleId, stock number, and unambiguous title with accurate counts and highest offer", () => {
    const leads: LeadItem[] = [
      {
        id: "l-1",
        name: "Daniel Morrison",
        email: "daniel@example.com",
        phone: "0412888999",
        vehicleId: "v-1",
        source: "Website Enquiry",
        stage: "new",
        createdAt: "2026-12-24T08:00:00.000Z",
        message: "General question about warranty",
      },
      {
        id: "l-2",
        name: "Claire Nguyen",
        email: "claire@example.com",
        phone: "0412111222",
        vehicleId: "v-1",
        source: "Online Offer",
        stage: "negotiating",
        createdAt: "2026-12-25T09:00:00.000Z",
        message: "BUYER OFFER: $33,500 Drive Away (Advertised: $34,990)",
      },
      {
        id: "l-3",
        name: "Liam Chen",
        email: "liam@example.com",
        phone: "0412333444",
        vehicleStockNumber: "S-1042",
        source: "Online Offer",
        stage: "contacted",
        createdAt: "2026-12-24T12:00:00.000Z",
        message: "BUYER OFFER: $31,900 Drive Away (Advertised: $34,990)",
      },
      {
        id: "l-4",
        name: "Amanda Watson",
        email: "amanda@example.com",
        phone: "0423456789",
        vehicleTitle: "2020 Hyundai i30 Active",
        source: "Finance Enquiry",
        stage: "negotiating",
        createdAt: "2026-12-24T15:00:00.000Z",
        message: "Seeking weekly finance quote",
      },
      {
        id: "l-other-branch",
        name: "Hidden Branch Lead",
        email: "hidden@example.com",
        phone: "0499999999",
        vehicleId: "v-unauthorized-branch",
        source: "Website Enquiry",
        stage: "new",
        createdAt: "2026-12-25T10:00:00.000Z",
        message: "Should not attach to authorized vehicles",
      },
    ];

    const grouped = groupLeadsByVehicle(SAMPLE_VEHICLES, leads);

    expect(grouped["v-1"]).toBeDefined();
    expect(grouped["v-1"].total).toBe(3);
    expect(grouped["v-1"].generalEnquiries).toBe(1);
    expect(grouped["v-1"].offers).toBe(2);
    expect(grouped["v-1"].negotiating).toBe(1);
    expect(grouped["v-1"].highestOffer).toEqual({
      formatted: "$33,500",
      cents: 3350000,
    });
    // Sorted newest first
    expect(grouped["v-1"].items.map((i) => i.lead.id)).toEqual(["l-2", "l-3", "l-1"]);

    expect(grouped["v-2"]).toBeDefined();
    expect(grouped["v-2"].total).toBe(1);
    expect(grouped["v-2"].financeEnquiries).toBe(1);
    expect(grouped["v-2"].negotiating).toBe(1);

    // No leads on v-3 or unauthorized vehicle
    expect(grouped["v-3"]).toBeUndefined();
    expect(grouped["v-unauthorized-branch"]).toBeUndefined();

    // Filter tabs work cleanly
    expect(filterClassifiedLeads(grouped["v-1"].items, "all")).toHaveLength(3);
    expect(filterClassifiedLeads(grouped["v-1"].items, "general_enquiry")).toHaveLength(1);
    expect(filterClassifiedLeads(grouped["v-1"].items, "offer")).toHaveLength(2);
    expect(filterClassifiedLeads(grouped["v-1"].items, "negotiating")).toHaveLength(1);
    expect(filterClassifiedLeads(grouped["v-2"].items, "other")).toHaveLength(1);
  });

  it("refuses ambiguous title fallback when two vehicles share year, make, and model", () => {
    const duplicateModels = [
      SAMPLE_VEHICLES[0],
      {
        ...SAMPLE_VEHICLES[0],
        id: "v-1-dup",
        stock_number: "S-9999",
        vin: "6T1AA11A11A999999",
        variant: "Cruiser AWD",
      },
    ];

    const titleOnlyLead: LeadItem = {
      id: "l-ambig",
      name: "Jordan Taylor",
      email: "jordan@example.com",
      phone: "0411111111",
      vehicleTitle: "2021 Toyota RAV4",
      source: "Website Enquiry",
      stage: "new",
      createdAt: "2026-12-25T10:00:00.000Z",
    };

    const grouped = groupLeadsByVehicle(duplicateModels, [titleOnlyLead]);
    expect(grouped["v-1"]).toBeUndefined();
    expect(grouped["v-1-dup"]).toBeUndefined();
  });
});
