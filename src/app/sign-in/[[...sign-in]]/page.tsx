import { isNativeRequest } from "@/lib/native";
import { safeNextPath } from "@/lib/safe-next";
import AuthForm from "../AuthForm";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const [params, native] = await Promise.all([searchParams, isNativeRequest()]);
  return <AuthForm mode="sign-in" next={safeNextPath(params.next)} native={native} />;
}
