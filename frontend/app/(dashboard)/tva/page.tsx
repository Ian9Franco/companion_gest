import { RouteMarker } from "@/components/layout/RouteMarker";
import { TvaPipelineView } from "@/components/tva/TvaPipelineView";

export default function TvaPage() {
  return (
    <RouteMarker route="/tva">
      <TvaPipelineView />
    </RouteMarker>
  );
}
