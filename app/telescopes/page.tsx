import { redirect } from "next/navigation";

/** The telescope catalog now lives inside Settings. */
export default function TelescopesRedirect() {
  redirect("/settings#equipment");
}
