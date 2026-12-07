export interface AustralianCitySeo {
  slug: string;
  cityName: string;
  state: "NSW" | "VIC" | "QLD" | "WA" | "SA";
  regulator: string;
  licenceTerm: string;
  localHubs: string;
  title: string;
  description: string;
}

export const AUSTRALIAN_CITY_SEO: AustralianCitySeo[] = [
  {
    slug: "sydney",
    cityName: "Sydney",
    state: "NSW",
    regulator: "NSW Fair Trading",
    licenceTerm: "Motor Dealer Licence (MD) & Form 1/5",
    localHubs: "Parramatta, Granville, Lansvale, Liverpool & Alexandria",
    title: "Used Car Dealership Software in Sydney, NSW | Carfire Australia",
    description:
      "Fast Next.js dealer websites, ACL s 48 drive-away pricing, NSW Fair Trading Form 5 window cards, and CRM leads for Sydney independent car yards.",
  },
  {
    slug: "melbourne",
    cityName: "Melbourne",
    state: "VIC",
    regulator: "Consumer Affairs Victoria (CAV)",
    licenceTerm: "VIC LMCT & Form 2 Dealings Book",
    localHubs: "Dandenong, Moorabbin, Essendon Fields, Hoppers Crossing & Ringwood",
    title: "Used Car Dealership Software in Melbourne, VIC | Carfire Australia",
    description:
      "LMCT-ready electronic dealings register, VIC Form 2 handover notices, and high-speed mobile storefronts built for Melbourne motor car traders.",
  },
  {
    slug: "brisbane",
    cityName: "Brisbane",
    state: "QLD",
    regulator: "QLD Office of Fair Trading (OFT)",
    licenceTerm: "QLD Motor Dealer Licence & Form 5",
    localHubs: "Moorooka Magic Mile, Slacks Creek, Kedron & Brendale",
    title: "Used Car Dealership Software in Brisbane, QLD | Carfire Australia",
    description:
      "Power your Brisbane car yard with QLD OFT Class A/B warranty calculation, PPSR checks, Facebook AIA feeds, and instant WhatsApp leads.",
  },
  {
    slug: "perth",
    cityName: "Perth",
    state: "WA",
    regulator: "WA Consumer Protection (DMIRS)",
    licenceTerm: "WA Motor Vehicle Dealer Licence",
    localHubs: "Victoria Park, Wangara, Osborne Park & Rockingham",
    title: "Used Car Dealership Software in Perth, WA | Carfire Australia",
    description:
      "Modern dealer websites, CSV stock migration, and BAS Margin Scheme accounting for independent used-car yards across Perth and WA.",
  },
  {
    slug: "adelaide",
    cityName: "Adelaide",
    state: "SA",
    regulator: "Consumer and Business Services (CBS)",
    licenceTerm: "SA Second-Hand Vehicle Dealer Licence",
    localHubs: "Main North Road, Port Road, Marion & Modbury",
    title: "Used Car Dealership Software in Adelaide, SA | Carfire Australia",
    description:
      "Replace slow legacy DMS sites in Adelaide with sub-second storefronts, R2 vehicle galleries, and integrated CRM lead tracking.",
  },
];

export function getAustralianCitySeo(slug: string): AustralianCitySeo | undefined {
  return AUSTRALIAN_CITY_SEO.find((c) => c.slug === slug.trim().toLowerCase());
}
