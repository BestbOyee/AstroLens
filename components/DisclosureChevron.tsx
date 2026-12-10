/**
 * Chevron for a `<details>` summary.
 *
 * Summaries hide the native marker with `list-none`, so this supplies the
 * affordance instead. Rotation comes from the enclosing `details` carrying
 * `group`, which every caller adds.
 */
export default function DisclosureChevron({
  className = "h-2.5 w-2.5",
}: {
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 12 12"
      className={`${className} shrink-0 transition-transform group-open:rotate-180`}
    >
      <path
        d="M2 4.5 6 8.5 10 4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
