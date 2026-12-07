"use client";

import { useParams } from "next/navigation";
import { AdminProductForm } from "@/components/AdminProductForm";

export default function AdminEditProductPage() {
  const params = useParams<{ productId: string }>();
  return <AdminProductForm productId={params?.productId} />;
}
