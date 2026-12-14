import { Suspense } from "react";
import { PlannerView } from "@/components/planner/PlannerView";
import { RouteMarker } from "@/components/layout/RouteMarker";

export default function PlannerPage() {
  return (
    <RouteMarker route="/planner">
      <Suspense fallback={null}>
        <PlannerView />
      </Suspense>
    </RouteMarker>
  );
}