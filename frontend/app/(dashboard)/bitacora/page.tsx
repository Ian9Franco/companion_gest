import { BitacoraView } from "@/components/bitacora/BitacoraView";
import { RouteMarker } from "@/components/layout/RouteMarker";

export default function BitacoraPage() {
  return (
    <RouteMarker route="/bitacora">
      <BitacoraView />
    </RouteMarker>
  );
}
