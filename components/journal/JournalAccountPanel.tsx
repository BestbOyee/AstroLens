"use client";

import { useState } from "react";

/**
 * Optional cloud account panel.
 *
 * Without Supabase environment variables this renders a short setup note and
 * the journal stays local. With them it offers email/password sign-in and a
 * manual sync, so nothing uploads without an explicit action.
 */
export default function JournalAccountPanel({
  configured,
  email,
  loading,
  authError,
  syncStatus,
  syncError,
  lastSyncedAt,
  observationCount,
  onSignIn,
  onSignUp,
  onSignOut,
  onSync,
}: {
  configured: boolean;
  email: string | null;
  loading: boolean;
  authError: string | null;
  syncStatus: "idle" | "syncing" | "error";
  syncError: string | null;
  lastSyncedAt: Date | null;
  observationCount: number;
  onSignIn: (email: string, password: string) => Promise<void>;
  onSignUp: (email: string, password: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onSync: () => Promise<void>;
}) {
  const [emailInput, setEmailInput] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  if (!configured) {
    return (
      <section className="rounded-xl border border-gray-300 bg-white/40 p-3 text-xs leading-5 text-gray-600 sm:p-4 dark:border-gray-700 dark:bg-gray-900/30 dark:text-gray-300">
        <p className="font-semibold text-gray-800 dark:text-gray-100">
          Cloud sync is not configured
        </p>
        <p className="mt-1">
          The journal is stored in this browser. To sync it to Supabase, add{" "}
          <code className="rounded bg-gray-200 px-1 dark:bg-gray-800">
            NEXT_PUBLIC_SUPABASE_URL
          </code>{" "}
          and{" "}
          <code className="rounded bg-gray-200 px-1 dark:bg-gray-800">
            NEXT_PUBLIC_SUPABASE_ANON_KEY
          </code>{" "}
          to <code>.env.local</code>, then run{" "}
          <code className="rounded bg-gray-200 px-1 dark:bg-gray-800">
            supabase/schema.sql
          </code>{" "}
          in the project&apos;s SQL editor.
        </p>
      </section>
    );
  }

  if (loading) {
    return (
      <p className="rounded-xl border border-gray-300 p-3 text-xs text-gray-500 dark:border-gray-700">
        Checking your account...
      </p>
    );
  }

  if (!email) {
    const submit = async (mode: "sign-in" | "sign-up") => {
      if (!emailInput || !password) return;

      setBusy(true);
      try {
        if (mode === "sign-in") await onSignIn(emailInput, password);
        else await onSignUp(emailInput, password);
      } finally {
        setBusy(false);
      }
    };

    return (
      <section className="space-y-3 rounded-xl border border-gray-300 bg-white/40 p-3 sm:p-4 dark:border-gray-700 dark:bg-gray-900/30">
        <div>
          <p className="text-sm font-semibold">Sync your journal</p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Sign in to keep observations across devices. Nothing uploads until
            you press Sync.
          </p>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <label className="block text-xs font-medium text-gray-600 dark:text-gray-300">
            Email
            <input
              type="email"
              autoComplete="email"
              value={emailInput}
              onChange={(event) => setEmailInput(event.target.value)}
              className="mt-1 block min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
            />
          </label>

          <label className="block text-xs font-medium text-gray-600 dark:text-gray-300">
            Password
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1 block min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy || !emailInput || !password}
            onClick={() => void submit("sign-in")}
            className="inline-flex min-h-11 items-center rounded-full bg-sky-600 px-4 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-40"
          >
            Sign in
          </button>
          <button
            type="button"
            disabled={busy || !emailInput || !password}
            onClick={() => void submit("sign-up")}
            className="inline-flex min-h-11 items-center rounded-full border border-gray-300 px-4 text-xs font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-40 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
          >
            Create account
          </button>
        </div>

        {authError && (
          <p className="rounded-lg border border-amber-500/40 p-2 text-xs text-amber-800 dark:text-amber-300">
            {authError}
          </p>
        )}
      </section>
    );
  }

  return (
    <section className="space-y-2 rounded-xl border border-gray-300 bg-white/40 p-3 sm:p-4 dark:border-gray-700 dark:bg-gray-900/30">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">Signed in as {email}</p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {observationCount} local observation
            {observationCount === 1 ? "" : "s"}
            {lastSyncedAt
              ? ` · last synced ${lastSyncedAt.toLocaleTimeString()}`
              : " · not synced yet"}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={syncStatus === "syncing"}
            onClick={() => void onSync()}
            className="inline-flex min-h-11 items-center rounded-full bg-sky-600 px-4 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-40"
          >
            {syncStatus === "syncing" ? "Syncing..." : "Sync now"}
          </button>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex min-h-11 items-center rounded-full border border-gray-300 px-3 text-xs font-medium text-gray-600 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
          >
            Sign out
          </button>
        </div>
      </div>

      {syncError && (
        <p className="rounded-lg border border-amber-500/40 p-2 text-xs text-amber-800 dark:text-amber-300">
          {syncError}
        </p>
      )}
    </section>
  );
}
