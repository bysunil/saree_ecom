"use client";

import { useEffect } from "react";
import { HeritageStatusScene } from "@/components/HeritageStatusScene";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return <HeritageStatusScene status={500} onRetry={reset} />;
}
