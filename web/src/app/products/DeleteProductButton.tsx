"use client";

import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { Button } from "@/components/ui/button";
import { HoldToDelete } from "@/components/HoldToDelete";

export function DeleteProductButton({ action }: { action: () => Promise<{ ok: true } | { ok: false; error: string }> }) {
  const router = useRouter();
  return (
    <HoldToDelete
      trigger={
        <Button type="button" variant="destructive" size="sm">
          <Icon name="delete" size={18} /> Delete product
        </Button>
      }
      title="Delete this product?"
      description="This permanently removes the product and its stock history."
      action={action}
      onDeleted={() => router.push("/products")}
      successMessage="Product deleted."
    />
  );
}
