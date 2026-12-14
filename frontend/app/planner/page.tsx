import { Suspense } from "react";
import { PlannerView } from "@/components/planner/PlannerView";

export default function PlannerPage() {
  return (
    <Suspense fallback={null}>
      <PlannerView />
    </Suspense>
  );
}