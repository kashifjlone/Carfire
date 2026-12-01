/**
 * Segregated private acquisition + reconditioning costs (mirrors `vehicle_private` table).
 * Strictly restricted to Owner, Admin, and Manager roles — never exposed to public storefront RPCs.
 */
export const SAMPLE_VEHICLE_PRIVATE_COSTS_CENTS: Record<string, number> = {
  "v-1": 2920000, // $29,200 cost on $34,990 RAV4
  "v-2": 1760000, // $17,600 cost on $21,990 i30
  "v-3": 3680000, // $36,800 cost on $42,990 Ranger
};
