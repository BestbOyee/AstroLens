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
import type {
  AppPreferences,
  ObservatoryProfile,
  VisualPreset,
} from "@/lib/appSettings";
import { useAppSettings } from "@/hooks/useAppSettings";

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

  /** Saved observing sites, each with its own horizon and Bortle estimate. */
  profiles: ObservatoryProfile[];
  activeProfileId: string | null;
  defaultProfileId: string | null;
  activeProfile: ObservatoryProfile | null;
  addProfile: (name: string, notes?: string) => ObservatoryProfile | null;
  updateProfile: (
    id: string,
    partial: Partial<Omit<ObservatoryProfile, "id">>,
  ) => void;
  deleteProfile: (id: string) => void;
  setActiveProfile: (id: string) => void;
  setDefaultProfile: (id: string | null) => void;

  preferences: AppPreferences;
  updatePreferences: <K extends keyof AppPreferences>(
    section: K,
    partial: Partial<AppPreferences[K]>,
  ) => void;
  applyVisualPreset: (preset: Exclude<VisualPreset, "custom">) => void;
  resetPreferences: () => void;
  resetAll: () => void;
}

const ObservatoryContext =
  createContext<ObservatoryContextValue | null>(null);

export function ObservatoryProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { settings, loaded, actions } = useAppSettings();

  const activeProfile = useMemo(
    () =>
      settings.profiles.find(
        (profile) => profile.id === settings.activeProfileId,
      ) ?? null,
    [settings.profiles, settings.activeProfileId],
  );

  const setLocation = useCallback(
    (location: ObserverLocation) => actions.setLocation(location),
    [actions],
  );

  const setHorizon = useCallback(
    (horizon: HorizonProfile) => actions.setHorizon(horizon),
    [actions],
  );

  const setBortleClass = useCallback(
    (level: number) => actions.setBortleClass(level),
    [actions],
  );

  const setTelescopeId = useCallback(
    (id: string | null) => actions.setTelescopeId(id),
    [actions],
  );

  const setEyepieceId = useCallback(
    (id: string) => actions.setEyepieceId(id),
    [actions],
  );

  const confirmLocation = useCallback(
    () => actions.confirmLocation(),
    [actions],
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
      profiles: settings.profiles,
      activeProfileId: settings.activeProfileId,
      defaultProfileId: settings.defaultProfileId,
      activeProfile,
      addProfile: actions.addProfile,
      updateProfile: actions.updateProfile,
      deleteProfile: actions.deleteProfile,
      setActiveProfile: actions.setActiveProfile,
      setDefaultProfile: actions.setDefaultProfile,
      preferences: settings.preferences,
      updatePreferences: actions.updatePreferences,
      applyVisualPreset: actions.applyVisualPreset,
      resetPreferences: actions.resetPreferences,
      resetAll: actions.resetAll,
    }),
    [
      settings,
      loaded,
      activeProfile,
      actions,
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
