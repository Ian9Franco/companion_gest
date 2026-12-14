import { Suspense } from "react";
import { TasksView } from "@/components/tasks/TasksView";
import { RouteMarker } from "@/components/layout/RouteMarker";

export default function TasksPage() {
  return (
    <RouteMarker route="/tasks">
      <Suspense fallback={null}>
        <TasksView />
      </Suspense>
    </RouteMarker>
  );
}
