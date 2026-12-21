import AuthForm from "@/app/sign-in/AuthForm";
import { safeNextPath } from "@/lib/safe-next";

export default async function StudentSignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  return <AuthForm mode="sign-up" next={safeNextPath((await searchParams).next)} />;
}
