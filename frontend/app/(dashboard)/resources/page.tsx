import { ResourcesView } from "@/components/resources/ResourcesView";
import { RouteMarker } from "@/components/layout/RouteMarker";

export default function ResourcesPage() {
  return (
    <RouteMarker route="/resources">
      <ResourcesView />
    </RouteMarker>
  );
}
