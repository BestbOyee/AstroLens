"use client";

import { useMemo, useSyncExternalStore } from "react";

import {
  EMPTY_EQUIPMENT_COLLECTION,
  addConfiguration,
  addPersonalItem,
  clearEquipmentCollection,
  getActiveConfiguration,
  getEquipmentServerSnapshot,
  getEquipmentSnapshot,
  removeConfiguration,
  removePersonalItem,
  resolveConfiguration,
  saveEquipmentCollection,
  setActiveConfiguration,
  setActiveItem,
  setEyePupilMm,
  subscribeToEquipment,
  updateConfiguration,
  updatePersonalItem,
  type AddItemInput,
  type ConfigurationInput,
  type EquipmentCollection,
  type PersonalEquipment,
} from "@/lib/equipmentCollection";

/**
 * Personal equipment and saved setups.
 *
 * The store is read through `useSyncExternalStore` so the server render and the
 * first client render agree. Every mutation writes the whole validated record,
 * which keeps the store a single source of truth for the page, the settings
 * card, and any future scoring integration.
 */
export function useEquipmentCollection() {
  const collection = useSyncExternalStore(
    subscribeToEquipment,
    getEquipmentSnapshot,
    getEquipmentServerSnapshot,
  );

  const activeConfiguration = useMemo(
    () => getActiveConfiguration(collection),
    [collection],
  );

  const resolved = useMemo(
    () => resolveConfiguration(collection, activeConfiguration),
    [collection, activeConfiguration],
  );

  function save(next: EquipmentCollection) {
    saveEquipmentCollection(next);
  }

  return {
    collection,
    activeConfiguration,
    resolved,
    addCatalogItem(input: AddItemInput) {
      const result = addPersonalItem(collection, input);
      if (result.problems.length === 0 && !result.duplicate) {
        save(result.collection);
      }
      return result;
    },
    updateItem(
      id: string,
      partial: Partial<Omit<PersonalEquipment, "id" | "createdAt">>,
    ) {
      const result = updatePersonalItem(collection, id, partial);
      if (result.problems.length === 0) save(result.collection);
      return result;
    },
    removeItem(id: string) {
      save(removePersonalItem(collection, id));
    },
    setActiveItem(id: string | null) {
      save(setActiveItem(collection, id));
    },
    addSetup(input: ConfigurationInput) {
      const result = addConfiguration(collection, input);
      if (result.configuration) save(result.collection);
      return result;
    },
    updateSetup(id: string, partial: Partial<ConfigurationInput>) {
      save(updateConfiguration(collection, id, partial));
    },
    removeSetup(id: string) {
      save(removeConfiguration(collection, id));
    },
    activateSetup(id: string | null) {
      save(setActiveConfiguration(collection, id));
    },
    setEyePupil(value: number | null) {
      save(setEyePupilMm(collection, value));
    },
    reset() {
      clearEquipmentCollection();
    },
    isEmpty:
      collection.items.length === 0 &&
      collection.configurations.length === EMPTY_EQUIPMENT_COLLECTION.configurations.length,
  };
}
