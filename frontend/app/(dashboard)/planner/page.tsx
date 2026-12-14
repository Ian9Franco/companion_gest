import { Suspense } from "react";
import { PlannerView } from "@/components/planner/PlannerView";
import { RouteMarker } from "@/components/layout/RouteMarker";

export default function PlannerPage() {
  return (
    <RouteMarker route="/planner" className="flex min-h-0 flex-1 flex-col">
      <Suspense fallback={null}>
        <PlannerView />
      </Suspense>
    </RouteMarker>
  );
}