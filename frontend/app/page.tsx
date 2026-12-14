import { DashboardView } from "@/components/dashboard/DashboardView";
import { RouteMarker } from "@/components/layout/RouteMarker";

export default function HomePage() {
  return (
    <RouteMarker route="/">
      <DashboardView />
    </RouteMarker>
  );
}
