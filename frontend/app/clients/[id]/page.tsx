import React, { Suspense } from "react";
import { ClientDossierPage } from "@/components/clients/ClientDossierPage";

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
    <Suspense fallback={<div className="p-6 text-xs text-[#9A968E]">Cargando ficha 360°...</div>}>
      <ClientDetailContent params={params} />
    </Suspense>
  );
}
