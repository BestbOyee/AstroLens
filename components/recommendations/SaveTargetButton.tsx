"use client";

/** Toggle for the saved observing list, shared by cards and compact rows. */
export default function SaveTargetButton({
  saved,
  onToggle,
  compact = false,
}: {
  saved: boolean;
  onToggle: () => void;
  /** Star-only variant for compact rows. */
  compact?: boolean;
}) {
  const label = saved ? "Remove from saved targets" : "Save target";

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={saved}
      aria-label={compact ? label : undefined}
      title={compact ? label : undefined}
      className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border text-xs font-medium ${
        compact ? "w-11" : "px-3"
      } ${
        saved
          ? "border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300"
          : "border-gray-300 text-gray-600 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
      }`}
    >
      <span aria-hidden="true">{saved ? "★" : "☆"}</span>
      {!compact && (saved ? "Saved" : "Save")}
    </button>
  );
}
