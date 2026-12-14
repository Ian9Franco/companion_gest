import { ResourcesView } from "@/components/resources/ResourcesView";
import { RouteMarker } from "@/components/layout/RouteMarker";

export default function ResourcesPage() {
  return (
    <RouteMarker route="/resources" className="min-w-0 max-w-full overflow-x-clip">
      <ResourcesView />
    </RouteMarker>
  );
}
