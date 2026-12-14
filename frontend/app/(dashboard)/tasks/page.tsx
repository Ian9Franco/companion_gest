import { Suspense } from "react";
import { TasksView } from "@/components/tasks/TasksView";
import { RouteMarker } from "@/components/layout/RouteMarker";

export default function TasksPage() {
  return (
    <RouteMarker route="/tasks" className="flex min-h-0 flex-1 flex-col">
      <Suspense fallback={null}>
        <TasksView />
      </Suspense>
    </RouteMarker>
  );
}
