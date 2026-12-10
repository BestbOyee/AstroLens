import { redirect } from "next/navigation";

/** Events now live in the Plan route; keep the old address working. */
export default function EventsRedirect() {
  redirect("/plan?tab=events");
}
