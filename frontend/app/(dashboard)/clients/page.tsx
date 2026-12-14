import { ClientsView } from "@/components/clients/ClientsView";
import { RouteMarker } from "@/components/layout/RouteMarker";

export default function ClientsPage() {
  return (
    <RouteMarker route="/clients">
      <ClientsView />
    </RouteMarker>
  );
}
