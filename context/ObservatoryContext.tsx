"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from "react";

import type {
  HorizonProfile,
  ObserverLocation,
} from "@/types/astronomy";

import { useObservatorySettings } from "@/hooks/useObservatorySettings";

interface ObservatoryContextValue {
  location: ObserverLocation;
  setLocation: (location: ObserverLocation) => void;
  /**
   * False until the observer has actually chosen a location. The shipped
   * default is New York, so an unconfirmed location must be presented as a
   * placeholder rather than as the user's sky.
   */
  locationConfirmed: boolean;
  confirmLocation: () => void;
  /** True once stored settings have been read from this browser. */
  settingsLoaded: boolean;
  horizon: HorizonProfile;
  setHorizon: (horizon: HorizonProfile) => void;
  bortleClass: number;
  setBortleClass: (level: number) => void;
  telescopeId: string | null;
  setTelescopeId: (id: string | null) => void;
  eyepieceId: string;
  setEyepieceId: (id: string) => void;
}

const ObservatoryContext =
  createContext<ObservatoryContextValue | null>(null);

export function ObservatoryProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { settings, loaded, update } = useObservatorySettings();

  const setLocation = useCallback(
    (location: ObserverLocation) => update({ location }),
    [update],
  );

  const setHorizon = useCallback(
    (horizon: HorizonProfile) => update({ horizon }),
    [update],
  );

  const setBortleClass = useCallback(
    (level: number) => update({ bortleClass: level }),
    [update],
  );

  const setTelescopeId = useCallback(
    (id: string | null) => update({ telescopeId: id }),
    [update],
  );

  const setEyepieceId = useCallback(
    (id: string) => update({ eyepieceId: id }),
    [update],
  );

  const confirmLocation = useCallback(
    () => update({ locationConfirmed: true }),
    [update],
  );

  const value = useMemo<ObservatoryContextValue>(
    () => ({
      location: settings.location,
      setLocation,
      locationConfirmed: settings.locationConfirmed,
      confirmLocation,
      settingsLoaded: loaded,
      horizon: settings.horizon,
      setHorizon,
      bortleClass: settings.bortleClass,
      setBortleClass,
      telescopeId: settings.telescopeId,
      setTelescopeId,
      eyepieceId: settings.eyepieceId,
      setEyepieceId,
    }),
    [
      settings,
      loaded,
      setLocation,
      confirmLocation,
      setHorizon,
      setBortleClass,
      setTelescopeId,
      setEyepieceId,
    ],
  );

  return (
    <ObservatoryContext.Provider value={value}>
      {children}
    </ObservatoryContext.Provider>
  );
}

export function useObservatory() {
  const context = useContext(ObservatoryContext);

  if (!context) {
    throw new Error(
      "useObservatory must be used inside ObservatoryProvider"
    );
  }

  return context;
}
