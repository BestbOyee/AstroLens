import { Suspense } from "react";
import { redirect } from "next/navigation";

/**
 * The dome is a view of the Sky route; keep old deep links working.
 *
 * `searchParams` is runtime data, so it is read inside a Suspense boundary and
 * the route still ships a prerendered shell.
 */
async function RedirectWithTarget({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<React.ReactNode> {
  const params = await searchParams;
  const target = typeof params.target === "string" ? params.target : null;

  redirect(
    target
      ? `/sky?view=3d&target=${encodeURIComponent(target)}`
      : "/sky?view=3d",
  );
}

export default function Sky3DPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={null}>
      <RedirectWithTarget searchParams={searchParams} />
    </Suspense>
  );
}
