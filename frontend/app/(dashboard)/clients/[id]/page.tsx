import React, { Suspense } from "react";
import { ClientDossierPage } from "@/components/clients/ClientDossierPage";
import { RouteMarker } from "@/components/layout/RouteMarker";

async function ClientDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ClientDossierPage clientId={id} />;
}

export default function ClientDetailRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <RouteMarker route="/clients">
      <Suspense fallback={<div className="p-6 text-xs text-[#9A968E]">Cargando ficha 360°...</div>}>
        <ClientDetailContent params={params} />
      </Suspense>
    </RouteMarker>
  );
}
