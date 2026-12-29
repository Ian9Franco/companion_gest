"use client";

import React from "react";
import { BrainCircuit } from "lucide-react";
import { ThemedModal } from "@/components/ui/ThemedModal";
import { AiClientStudioBody } from "@/components/ai/AiClientStudioBody";
import type { Client, TaskItem } from "@/lib/types";

interface AnalyzeClientAiModalProps {
  open?: boolean;
  client: Client;
  clientTasks: TaskItem[];
  onClose: () => void;
}

/**
 * Wrapper modal compatible hacia atrás; el flujo principal ahora vive en
 * `GlobalAiPromptDrawer` (FluidDrawer lateral transversal).
 */
export function AnalyzeClientAiModal({
  open = true,
  client,
  clientTasks,
  onClose,
}: AnalyzeClientAiModalProps) {
  return (
    <ThemedModal
      open={open}
      onClose={onClose}
      ariaLabel={`Analizar ${client.name} en tu IA`}
      title={`Analizar en tu IA · ${client.name}`}
      subtitle="Armá el prompt con el contexto real del cliente (métricas, cambios Meta, top anuncios, ROAS, notas y tareas) y abrilo en tu IA favorita."
      icon={<BrainCircuit className="w-4 h-4" />}
      bodyClassName="flex flex-col min-h-0 overflow-hidden"
    >
      <AiClientStudioBody
        client={client}
        clientTasks={clientTasks}
        active={open}
      />
    </ThemedModal>
  );
}
