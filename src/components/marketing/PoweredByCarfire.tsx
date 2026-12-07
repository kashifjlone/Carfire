import React from "react";
import Link from "next/link";

export function PoweredByCarfire({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 text-[11px] text-slate-400 ${className}`}>
      <span>Powered by</span>
      <Link href="/" className="font-bold text-blue-600 dark:text-blue-400 hover:underline">
        Carfire Australia
      </Link>
    </span>
  );
}
