import { redirect } from "next/navigation";

/** Planet details open over the planetarium. */
export default function PlanetsRedirect() {
  redirect("/sky?planet=jupiter");
}
