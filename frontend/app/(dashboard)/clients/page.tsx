import { ClientsView } from "@/components/clients/ClientsView";
import { RouteMarker } from "@/components/layout/RouteMarker";

export default function ClientsPage() {
  return (
    <RouteMarker route="/clients" className="min-w-0 max-w-full overflow-x-clip">
      <ClientsView />
    </RouteMarker>
  );
}
