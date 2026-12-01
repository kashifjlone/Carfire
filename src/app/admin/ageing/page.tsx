import React from "react";
import { StockAgeingDashboard } from "@/components/admin/StockAgeingDashboard";
import { SAMPLE_VEHICLES } from "@/lib/inventory/mock-data";
import { SAMPLE_VEHICLE_PRIVATE_COSTS_CENTS } from "@/lib/reports/ageing-data";

export default function AdminStockAgeingPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight">Stock Ageing &amp; Yard Velocity</h1>
        <p className="text-sm text-slate-500">
          Track days-in-yard turn velocity, floorplan holding costs, and capital locked across active stock.
        </p>
      </div>

      <StockAgeingDashboard
        vehicles={SAMPLE_VEHICLES}
        privateCostMap={SAMPLE_VEHICLE_PRIVATE_COSTS_CENTS}
      />
    </div>
  );
}
