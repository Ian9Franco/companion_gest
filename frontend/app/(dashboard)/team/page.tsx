import { Suspense } from "react";
import { TeamView } from "@/components/team/TeamView";
import { RouteMarker } from "@/components/layout/RouteMarker";

export default function TeamPage() {
  return (
    <RouteMarker route="/team" className="flex min-h-0 flex-1 flex-col">
      <Suspense fallback={null}>
        <TeamView />
      </Suspense>
    </RouteMarker>
  );
}
