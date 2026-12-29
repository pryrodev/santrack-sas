import { WorkspaceAvailabilityGate } from "@/components/WorkspaceAvailabilityGate";

export default function PosLayout({ children }: { children: React.ReactNode }) {
  return <WorkspaceAvailabilityGate>{children}</WorkspaceAvailabilityGate>;
}
