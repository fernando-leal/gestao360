import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuthUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Acesso" };

export default async function Home() {
  const user = await getAuthUser();
  redirect(user ? "/dashboard" : "/login");
}
