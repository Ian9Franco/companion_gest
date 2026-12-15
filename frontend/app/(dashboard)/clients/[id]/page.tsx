"use client";

import React, { use } from "react";
import { ClientDossierPage } from "@/components/clients/ClientDossierPage";
import { RouteMarker } from "@/components/layout/RouteMarker";

export default function ClientDetailRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return (
    <RouteMarker route="/clients">
      <ClientDossierPage clientId={id} />
    </RouteMarker>
  );
}