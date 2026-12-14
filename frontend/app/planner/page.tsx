import React, { Suspense } from "react";
import { PlannerView } from "@/components/planner/PlannerView";

export default function PlannerPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-[#9A968E]">Cargando planificador...</div>}>
      <PlannerView />
    </Suspense>
  );
}
