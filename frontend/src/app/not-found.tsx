import Link from "next/link";
import { HeritageStatusScene } from "@/components/HeritageStatusScene";

export default function GlobalNotFound() {
  return (
    <HeritageStatusScene
      status={404}
      secondaryAction={
        <Link
          href="/collections"
          className="w-full sm:w-auto inline-flex items-center justify-center px-6 py-2.5 rounded border border-antique-gold bg-ivory-silk text-kanjeevaram-maroon text-xs font-semibold hover:bg-parchment-hover transition"
        >
          Explore Collections
        </Link>
      }
    />
  );
}
