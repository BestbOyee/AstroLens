"use client";

import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";

import {
  getSupabaseClient,
  isSupabaseConfigured,
} from "@/lib/supabaseClient";

/**
 * Optional Supabase authentication for the journal.
 *
 * When the environment variables are missing this hook reports `configured:
 * false` and does nothing, so the local journal remains fully usable.
 */
export function useJournalAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) return;

    let active = true;

    client.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setSession(data.session);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setLoading(false);
      });

    const { data } = client.auth.onAuthStateChange(
      (_event, nextSession) => {
        setSession(nextSession);
        setLoading(false);
      },
    );

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const client = getSupabaseClient();
    if (!client) return;

    setError(null);
    const { error: signInError } = await client.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) setError(signInError.message);
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    const client = getSupabaseClient();
    if (!client) return;

    setError(null);
    const { data, error: signUpError } = await client.auth.signUp({
      email,
      password,
    });

    if (signUpError) {
      setError(signUpError.message);
    } else if (!data.session) {
      setError(
        "Account created. Confirm the email address, then sign in to sync.",
      );
    }
  }, []);

  const signOut = useCallback(async () => {
    const client = getSupabaseClient();
    if (!client) return;

    await client.auth.signOut();
  }, []);

  return {
    configured: isSupabaseConfigured,
    session,
    user: session?.user ?? null,
    loading,
    error,
    signIn,
    signUp,
    signOut,
  };
}
