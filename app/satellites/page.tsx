import { redirect } from "next/navigation";

/** Satellite passes now live in the Plan route; keep the old address working. */
export default function SatellitesRedirect() {
  redirect("/plan?tab=passes");
}
