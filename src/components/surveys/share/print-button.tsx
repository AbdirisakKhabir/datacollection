"use client";

import { Button } from "@/components/ui/button";
import { PrinterIcon } from "@/icons";

export default function PrintButton({ label }: { label: string }) {
  return (
    <Button onClick={() => window.print()}>
      <PrinterIcon className="size-4" />
      {label}
    </Button>
  );
}
