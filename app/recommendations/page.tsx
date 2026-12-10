import { redirect } from "next/navigation";

/** Observing configuration now lives in Settings. */
export default function RecommendationsRedirect() {
  redirect("/settings");
}
