import type { VehicleSaleLedgerItem } from "@/lib/types/accounting";

export const SAMPLE_VEHICLE_SALES: VehicleSaleLedgerItem[] = [
  {
    id: "sale-101",
    invoiceNumber: "INV-2024-0412",
    saleDate: "2024-11-20",
    buyerName: "Michael Chang",
    buyerEmail: "m.chang@sydneytech.com.au",
    buyerPhone: "0412 888 777",
    buyerAddress: "42 George Street, Parramatta NSW 2150",
    vehicleStockNumber: "S1038",
    vin: "6T1AA11A11A998877",
    year: 2021,
    make: "Toyota",
    model: "Corolla Ascent Sport",
    purchasePriceCents: 2150000, // $21,500 acquisition
    salePriceCents: 2699000, // $26,990 Drive Away
    grossMarginCents: 549000, // $5,490 margin
    gstScheme: "margin_scheme",
    gstPayableCents: 49909, // $499.09 GST on margin
    netDealerRevenueCents: 2649091,
    tradeInAllowanceCents: 600000,
    paymentMethod: "Finance Settlement",
    branchName: "Main Showroom (Granville)",
  },
  {
    id: "sale-102",
    invoiceNumber: "INV-2024-0413",
    saleDate: "2024-11-22",
    buyerName: "Sarah Fitzpatrick",
    buyerEmail: "s.fitz@coastalenergy.com.au",
    buyerPhone: "0423 444 555",
    buyerAddress: "18 Ocean Avenue, Manly NSW 2095",
    vehicleStockNumber: "S1039",
    vin: "6T1AA11A11A887766",
    year: 2020,
    make: "Mazda",
    model: "CX-5 Maxx Sport",
    purchasePriceCents: 2500000, // $25,000 acquisition
    salePriceCents: 3189000, // $31,890 Drive Away
    grossMarginCents: 689000, // $6,890 margin
    gstScheme: "margin_scheme",
    gstPayableCents: 62636, // $626.36 GST on margin
    netDealerRevenueCents: 3126364,
    paymentMethod: "EFT / Bank Transfer",
    branchName: "Main Showroom (Granville)",
  },
  {
    id: "sale-103",
    invoiceNumber: "INV-2024-0414",
    saleDate: "2024-11-25",
    buyerName: "Apex Logistics Pty Ltd",
    buyerEmail: "fleet@apexlogistics.com.au",
    buyerPhone: "02 9876 1234",
    buyerAddress: "88 Commercial Drive, Eastern Creek NSW 2766",
    vehicleStockNumber: "S1040",
    vin: "6T1AA11A11A776655",
    year: 2019,
    make: "Ford",
    model: "Ranger XLT 4x4",
    purchasePriceCents: 3400000, // $34,000 acquisition
    salePriceCents: 4250000, // $42,500 Drive Away (commercial purchase)
    grossMarginCents: 850000,
    gstScheme: "full_taxable",
    gstPayableCents: 386364, // $3,863.64 Full Taxable (1/11th)
    netDealerRevenueCents: 3863636,
    paymentMethod: "Finance Settlement",
    branchName: "Commercial Ute Yard (Parramatta)",
  },
  {
    id: "sale-104",
    invoiceNumber: "INV-2024-0415",
    saleDate: "2024-11-27",
    buyerName: "David O'Sullivan",
    buyerEmail: "david.osullivan@gmail.com",
    buyerPhone: "0434 222 111",
    buyerAddress: "12 Church Street, Ryde NSW 2112",
    vehicleStockNumber: "S1041",
    vin: "6T1AA11A11A665544",
    year: 2022,
    make: "Hyundai",
    model: "Tucson Elite AWD",
    purchasePriceCents: 3200000, // $32,000
    salePriceCents: 3899000, // $38,990 Drive Away
    grossMarginCents: 699000,
    gstScheme: "margin_scheme",
    gstPayableCents: 63545, // $635.45 GST
    netDealerRevenueCents: 3835455,
    tradeInAllowanceCents: 1200000,
    paymentMethod: "Card / Cash Deposit",
    branchName: "Main Showroom (Granville)",
  },
];
