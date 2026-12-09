import { redirect } from "next/navigation";
import { getAuthUser } from "@/lib/auth";
import { ForgotForm } from "./forgot-form";

export const metadata = { title: "Recuperar senha" };

export default async function ForgotPage() {
  const user = await getAuthUser();
  if (user) redirect("/dashboard");
  return <ForgotForm demo={process.env.NODE_ENV !== "production"} />;
}
