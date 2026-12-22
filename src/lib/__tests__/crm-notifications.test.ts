import { describe, expect, it } from "vitest";
import { buildNewLeadEmailPayload } from "@/lib/crm/notifications";

describe("CRM Automated Lead Notifications", () => {
  it("routes auto-assigned leads to the assigned team member with rule attribution", () => {
    const email = buildNewLeadEmailPayload({
      recipientEmail: "sarah@southernauto.com.au",
      recipientName: "Sarah Sales",
      dealershipName: "Southern Auto Group",
      buyerName: "Liam O'Connor",
      buyerPhone: "0412 345 678",
      buyerEmail: "liam@example.com",
      vehicleTitle: "2022 Toyota RAV4 GXL",
      source: "Online Offer",
      message: "BUYER OFFER: $34,500 Drive Away",
      assigneeName: "Sarah Sales",
      ruleName: "Offers to Senior Sales",
    });

    expect(email.toEmail).toBe("sarah@southernauto.com.au");
    expect(email.toName).toBe("Sarah Sales");
    expect(email.subject).toContain("[Lead Assigned]");
    expect(email.subject).toContain("Online Offer");
    expect(email.subject).toContain("Liam O'Connor");
    expect(email.textContent).toContain("Offers to Senior Sales");
    expect(email.textContent).toContain("0412 345 678");
    expect(email.textContent).toContain("BUYER OFFER: $34,500 Drive Away");
  });

  it("falls back cleanly to dealership-wide New Lead subject when unassigned", () => {
    const email = buildNewLeadEmailPayload({
      recipientEmail: "leads@southernauto.com.au",
      recipientName: "Southern Auto Group",
      dealershipName: "Southern Auto Group",
      buyerName: "Aisha Patel",
      buyerPhone: "0499 111 222",
      source: "Website Enquiry",
    });

    expect(email.subject).toBe(
      "[New Lead] Website Enquiry: Aisha Patel — General Dealership Enquiry"
    );
    expect(email.textContent).toContain("A new buyer enquiry has arrived");
    expect(email.textContent).toContain("0499 111 222");
  });
});
