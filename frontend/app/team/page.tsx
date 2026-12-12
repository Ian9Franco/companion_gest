import { Suspense } from "react";
import { TeamView } from "@/components/team/TeamView";

export default function TeamPage() {
  return (
    <Suspense fallback={null}>
      <TeamView />
    </Suspense>
  );
}
