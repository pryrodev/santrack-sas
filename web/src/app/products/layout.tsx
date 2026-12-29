import { WorkspaceAvailabilityGate } from "@/components/WorkspaceAvailabilityGate";

export default function ProductsLayout({ children }: { children: React.ReactNode }) {
  return <WorkspaceAvailabilityGate>{children}</WorkspaceAvailabilityGate>;
}
