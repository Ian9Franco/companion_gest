import { CommissionsView } from "@/components/commissions/CommissionsView";
import { RouteMarker } from "@/components/layout/RouteMarker";

export default function CommissionsPage() {
  return (
    <RouteMarker route="/commissions">
      <CommissionsView />
    </RouteMarker>
  );
}
