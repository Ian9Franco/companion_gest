import { Suspense } from "react";
import { TeamView } from "@/components/team/TeamView";
import { RouteMarker } from "@/components/layout/RouteMarker";

export default function TeamPage() {
  return (
    <RouteMarker route="/team">
      <Suspense fallback={null}>
        <TeamView />
      </Suspense>
    </RouteMarker>
  );
}
