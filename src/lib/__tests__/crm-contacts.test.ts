import { describe, it, expect } from "vitest";
import type { LeadItem } from "@/components/admin/LeadsKanban";
import {
  buildContactsCsv,
  buildContactsFromRecords,
  filterContacts,
  isPlaceholderContactEmail,
  normalizeContactEmail,
  normalizeContactPhone,
  type RawCustomerRecord,
} from "@/lib/crm/contacts";

describe("CRM Auto-Saved Contacts & Vehicle Interests", () => {
  it("normalizes Australian phone numbers and strips synthetic placeholder emails", () => {
    expect(normalizeContactPhone("+61 412 345 678")).toBe("0412345678");
    expect(normalizeContactPhone("0412-345-678")).toBe("0412345678");
    expect(normalizeContactPhone("123")).toBe("");

    expect(isPlaceholderContactEmail("0412345678@walkin.local")).toBe(true);
    expect(isPlaceholderContactEmail("walkin@customer.local")).toBe(true);
    expect(isPlaceholderContactEmail("buyer@example.com.au")).toBe(false);

    expect(normalizeContactEmail("0412345678@walkin.local")).toBe("");
    expect(normalizeContactEmail("  Buyer@Example.COM.AU ")).toBe("buyer@example.com.au");
  });

  it("auto-merges inbound website leads and manual phone-call leads into deduplicated contacts with all car interests", () => {
    const customers: RawCustomerRecord[] = [
      {
        id: "cust-1",
        name: "Liam Cooper",
        email: "liam@example.com",
        phone: "0412 345 678",
        createdAt: "2026-12-20T09:00:00.000Z",
        updatedAt: "2026-12-25T10:00:00.000Z",
      },
      {
        id: "cust-orphan",
        name: "Past Buyer",
        email: "past@example.com",
        phone: "0499 111 222",
        createdAt: "2026-12-01T09:00:00.000Z",
      },
    ];

    const leads: LeadItem[] = [
      {
        id: "lead-web-1",
        customerId: "cust-1",
        name: "Liam Cooper",
        email: "liam@example.com",
        phone: "0412 345 678",
        vehicleId: "v-1",
        vehicleStockNumber: "S-1042",
        vehicleTitle: "2021 Toyota RAV4 GXL",
        source: "Website Enquiry",
        stage: "contacted",
        createdAt: "2026-12-20T09:05:00.000Z",
      },
      {
        id: "lead-phone-2",
        name: "Liam Cooper",
        email: "",
        phone: "+61 412 345 678",
        vehicleId: "v-2",
        vehicleStockNumber: "S-1043",
        vehicleTitle: "2020 Hyundai i30 Active",
        source: "Phone Call",
        stage: "negotiating",
        createdAt: "2026-12-25T10:00:00.000Z",
      },
      {
        id: "lead-phone-custom",
        name: "Sarah Khan",
        email: "0422999888@walkin.local",
        phone: "0422 999 888",
        vehicleTitle: "2022 Mazda CX-5 Touring",
        source: "Phone Call",
        stage: "new",
        createdAt: "2026-12-24T12:00:00.000Z",
      },
    ];

    const contacts = buildContactsFromRecords({ customers, leads });

    expect(contacts).toHaveLength(3);

    // Liam merged across website enquiry + phone call (+61 normalized to 04)
    const liam = contacts.find((c) => c.name === "Liam Cooper")!;
    expect(liam.leadCount).toBe(2);
    expect(liam.latestStage).toBe("negotiating");
    expect(liam.sources).toEqual(["Phone Call", "Website Enquiry"]);
    expect(liam.interests.map((i) => i.vehicleTitle)).toEqual([
      "2020 Hyundai i30 Active",
      "2021 Toyota RAV4 GXL",
    ]);

    // Sarah from phone call has custom car interest & placeholder email stripped
    const sarah = contacts.find((c) => c.name === "Sarah Khan")!;
    expect(sarah.email).toBe("");
    expect(sarah.phone).toBe("0422 999 888");
    expect(sarah.interests[0]?.vehicleTitle).toBe("2022 Mazda CX-5 Touring");
    expect(sarah.sources).toEqual(["Phone Call"]);

    // Persisted customer without leads still appears in Contacts directory
    const past = contacts.find((c) => c.id === "cust-orphan")!;
    expect(past.leadCount).toBe(0);
    expect(past.interests).toEqual([]);
  });

  it("filters contacts by buyer name, phone digits, car of interest, and source", () => {
    const contacts = buildContactsFromRecords({
      leads: [
        {
          id: "l-1",
          name: "Daniel Morrison",
          email: "daniel@example.com",
          phone: "0412 888 999",
          vehicleStockNumber: "S-1042",
          vehicleTitle: "2021 Toyota RAV4",
          source: "Website Enquiry",
          stage: "new",
          createdAt: "2026-12-25T08:00:00.000Z",
        },
        {
          id: "l-2",
          name: "Sarah Khan",
          email: "",
          phone: "0422 999 888",
          vehicleTitle: "2022 Mazda CX-5",
          source: "Phone Call",
          stage: "contacted",
          createdAt: "2026-12-25T09:00:00.000Z",
        },
      ],
    });

    expect(filterContacts(contacts, "RAV4")).toHaveLength(1);
    expect(filterContacts(contacts, "0422999")).toHaveLength(1);
    expect(filterContacts(contacts, "", "Phone Call").map((c) => c.name)).toEqual([
      "Sarah Khan",
    ]);
  });

  it("exports CSV with vehicle interests and neutralizes spreadsheet formula injection", () => {
    const contacts = buildContactsFromRecords({
      leads: [
        {
          id: "l-csv",
          name: "=HYPERLINK(\"http://evil\")",
          email: "safe@example.com",
          phone: "+61412345678",
          vehicleStockNumber: "S-1042",
          vehicleTitle: "2021 Toyota RAV4",
          source: "Phone Call",
          stage: "new",
          createdAt: "2026-12-25T09:00:00.000Z",
        },
      ],
    });

    const csv = buildContactsCsv(contacts);
    const lines = csv.split("\n");
    expect(lines[0]).toContain("Vehicles of Interest");
    expect(lines[1]).toContain("2021 Toyota RAV4 (#S-1042)");
    expect(lines[1]).toContain("'=HYPERLINK");
    expect(lines[1]).toContain("'+61412345678");
  });
});
