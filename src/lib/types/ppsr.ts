export type PpsrStatus = "clear" | "interest_registered" | "written_off" | "stolen" | "not_checked";

export interface PpsrSecurityInterest {
  securedPartyName: string; // e.g. "Toyota Finance Australia Limited"
  givingOfNoticeIdentifier: string; // e.g. "ACN 002 435 181"
  registrationNumber: string; // e.g. "202409150041239"
  registeredDate: string;
  collateralClass: string; // e.g. "Motor Vehicle"
  earliestUnamendedRegistrationDate: string;
}

export interface NevdisStatus {
  stolenStatus: "NOT_REPORTED_STOLEN" | "REPORTED_STOLEN";
  writtenOffStatus: "NO_RECORD" | "REPAIRABLE_WRITE_OFF" | "STATUTORY_WRITE_OFF";
  wovrJurisdiction?: "NSW" | "VIC" | "QLD" | "SA" | "WA" | "TAS" | "ACT" | "NT";
  wovrIncidentDate?: string;
  wovrDamageCodes?: string[]; // e.g. ["Impact (Front)", "Water Damage"]
  engineNumberMatch: boolean;
  registrationPlateMatched?: string;
}

export interface PpsrCertificate {
  certificateNumber: string; // Official Australian PPSR Certificate ID
  searchDate: string;
  vin: string;
  make: string;
  model: string;
  year: number;
  overallStatus: PpsrStatus;
  hasFinancialEncumbrance: boolean;
  securityInterests: PpsrSecurityInterest[];
  nevdis: NevdisStatus;
  searchConductedBy: string; // Licensed Motor Dealer name
  disclaimer: string;
}
