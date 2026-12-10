import { redirect } from "next/navigation";

/** Planet details now open over the sky chart. */
export default function PlanetsRedirect() {
  redirect("/sky?planet=jupiter");
}
