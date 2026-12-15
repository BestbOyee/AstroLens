"use client";

import { useMemo, useState } from "react";

import { astronomicalObjects } from "@/data/objects";
import { getEyepiece, getTelescope } from "@/data/telescopes";
import { useObservatory } from "@/context/ObservatoryContext";
import { useCurrentWeather } from "@/hooks/useCurrentWeather";
import { useEquipmentCollection } from "@/hooks/useEquipmentCollection";
import { useHourlyWeather } from "@/hooks/useHourlyWeather";
import { useNow } from "@/hooks/useNow";
import { useObservingSessions } from "@/hooks/useObservingSessions";
import { selectObservingGear } from "@/lib/equipmentGear";
import { createHourlyWeatherProvider } from "@/lib/hourlyWeather";
import { summarizeHorizonCoverage } from "@/lib/horizonVisibility";
import { getNakedEyeLimitForBortle } from "@/lib/optics";
import {
  addManualSessionTarget,
  buildSessionPlanInputs,
  createObservingSession,
  defaultSessionStart,
  describePlanChanges,
  filterObjectsForObjectives,
  mergeSessionTargets,
  sessionDateKey,
  sessionStartFromForm,
  sessionEndFromForm,
  sessionStatusLabel,
  sessionTargetsFromPlan,
  updateSessionTarget,
  type ObservingSession,
  type SessionFormState,
  type SessionTargetStatus,
} from "@/lib/observingSession";
import { buildSessionPlan } from "@/lib/sessionPlanner";
import SessionHistoryPanel from "@/components/planner/SessionHistoryPanel";
import SessionObservePanel from "@/components/planner/SessionObservePanel";
import SessionPlanPanel from "@/components/planner/SessionPlanPanel";

type SessionMode = "plan" | "observe" | "history";

const INITIAL_FORM: SessionFormState = {
  date: "",
  startTime: "20:00",
  durationHours: 6,
  minAltitude: 15,
  objectives: ["any"],
};

function toDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function toTimeInputValue(date: Date): string {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");

  return `${hours}:${minutes}`;
}

function createSessionId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function SessionView() {
  const { location, horizon, bortleClass, telescopeId, eyepieceId } =
    useObservatory();
  const { collection } = useEquipmentCollection();
  const { sessions, error, save, remove } = useObservingSessions();
  const nowMs = useNow();
  const now = nowMs > 0 ? new Date(nowMs) : null;

  const [mode, setMode] = useState<SessionMode>("plan");
  const [form, setForm] = useState<SessionFormState>(INITIAL_FORM);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [selectedObserveTargetId, setSelectedObserveTargetId] = useState<
    string | null
  >(null);
  const [dismissedNotice, setDismissedNotice] = useState<string | null>(null);

  const effectiveForm = useMemo<SessionFormState>(() => {
    if (form.date) return form;
    if (!nowMs) return form;

    const start = defaultSessionStart(new Date(nowMs));

    return {
      ...form,
      date: toDateInputValue(start),
      startTime: toTimeInputValue(start),
    };
  }, [form, nowMs]);

  const updateForm = (patch: Partial<SessionFormState>) => {
    setForm({ ...effectiveForm, ...patch });
  };

  const { weather } = useCurrentWeather(location.latitude, location.longitude);
  const { samples: hourlyWeather } = useHourlyWeather(
    location.latitude,
    location.longitude,
  );
  const weatherAt = useMemo(
    () => createHourlyWeatherProvider(hourlyWeather),
    [hourlyWeather],
  );

  const telescope = getTelescope(telescopeId);
  const eyepiece = getEyepiece(eyepieceId);
  const gear = useMemo(
    () =>
      selectObservingGear(collection, {
        nakedEyeLimitingMagnitude: getNakedEyeLimitForBortle(bortleClass),
        eyePupilMm: collection.eyePupilMm ?? null,
      }),
    [collection, bortleClass],
  );

  const equipmentLabel = gear?.usable
    ? gear.configurationName
    : telescope
      ? `${telescope.name}${eyepiece ? ` · ${eyepiece.name}` : ""}`
      : "Naked eye";
  const equipmentGeneral = !gear?.usable && telescopeId === null;
  const gearConfigurationId = gear?.configurationId ?? null;

  const start = useMemo(() => sessionStartFromForm(effectiveForm), [effectiveForm]);
  const end = useMemo(() => sessionEndFromForm(effectiveForm), [effectiveForm]);

  const sessionWeather = useMemo(() => {
    if (!start) return weather;
    return weatherAt(start) ?? weather;
  }, [start, weather, weatherAt]);

  const horizonCoverage = useMemo(
    () => summarizeHorizonCoverage(horizon),
    [horizon],
  );

  const filteredObjects = useMemo(
    () => filterObjectsForObjectives(astronomicalObjects, effectiveForm.objectives),
    [effectiveForm.objectives],
  );

  const plan = useMemo(() => {
    if (!start || !end) return null;

    return buildSessionPlan(
      filteredObjects,
      location,
      horizon,
      start,
      end,
      bortleClass,
      {
        weather: sessionWeather,
        telescope,
        eyepiece,
        gear,
        weatherAt,
        minAltitude: effectiveForm.minAltitude,
      },
    );
  }, [
    filteredObjects,
    start,
    end,
    location,
    horizon,
    bortleClass,
    sessionWeather,
    telescope,
    eyepiece,
    gear,
    weatherAt,
    effectiveForm.minAltitude,
  ]);

  const plannedTargets = useMemo(
    () => (plan ? sessionTargetsFromPlan(plan, plan.start) : []),
    [plan],
  );

  // A reload keeps the saved sessions but not the selected id. Fall back to the
  // session that starts at the planned instant so saving again updates it
  // instead of adding a second copy of the same night.
  const sessionAtPlannedStart = useMemo(() => {
    if (!start) return null;
    const key = start.toISOString();

    return sessions.find((session) => session.start === key) ?? null;
  }, [sessions, start]);

  const activeSession = useMemo(() => {
    if (activeSessionId) {
      const selected = sessions.find(
        (session) => session.id === activeSessionId,
      );
      if (selected) return selected;
    }

    return sessionAtPlannedStart;
  }, [activeSessionId, sessionAtPlannedStart, sessions]);

  const targets = useMemo(
    () => mergeSessionTargets(activeSession?.targets ?? [], plannedTargets),
    [activeSession?.targets, plannedTargets],
  );

  const planInputs = useMemo(() => {
    if (!start || !end) return null;

    return buildSessionPlanInputs({
      start,
      end,
      location,
      bortleClass,
      telescopeId,
      eyepieceId,
      gearConfigurationId,
      horizon,
      minAltitude: effectiveForm.minAltitude,
      objectives: effectiveForm.objectives,
      cloudCover: sessionWeather?.cloudCover ?? null,
    });
  }, [
    start,
    end,
    location,
    bortleClass,
    telescopeId,
    eyepieceId,
    gearConfigurationId,
    horizon,
    effectiveForm.minAltitude,
    effectiveForm.objectives,
    sessionWeather,
  ]);

  const updateNotice = useMemo(() => {
    if (!activeSession?.planInputs || !planInputs) return [];
    const reasons = describePlanChanges(activeSession.planInputs, planInputs);
    if (reasons.length === 0) return [];

    const key = `${activeSession.id}:${reasons.join("|")}`;
    return dismissedNotice === key ? [] : reasons;
  }, [activeSession, planInputs, dismissedNotice]);

  const cloudSamples = useMemo(() => {
    if (!plan) return [];
    const samples: { time: number; cloudCover: number | null }[] = [];

    for (
      let time = plan.start.getTime();
      time <= plan.end.getTime();
      time += 30 * 60_000
    ) {
      const sample = weatherAt(new Date(time));
      samples.push({ time, cloudCover: sample?.cloudCover ?? null });
    }

    return samples;
  }, [plan, weatherAt]);

  const conditions = useMemo(
    () => ({
      cloudCover:
        sessionWeather && Number.isFinite(sessionWeather.cloudCover)
          ? sessionWeather.cloudCover
          : null,
      moonIllumination: plan?.conditions.moon.illumination ?? null,
      sunPhase: plan?.conditions.sun.label ?? null,
    }),
    [sessionWeather, plan],
  );

  const buildCurrentSession = (
    base: ObservingSession | null,
  ): ObservingSession | null => {
    if (!start || !end || !plan || !planInputs) return base;

    if (base) {
      return {
        ...base,
        updatedAt: new Date().toISOString(),
        date: sessionDateKey(start.toISOString()),
        start: start.toISOString(),
        end: end.toISOString(),
        location: { ...location },
        bortleClass,
        equipment: {
          telescopeId,
          eyepieceId,
          gearConfigurationId,
          label: equipmentLabel,
          generalAssumptions: equipmentGeneral,
        },
        objectives: effectiveForm.objectives,
        minAltitude: effectiveForm.minAltitude,
        horizonPointCount: horizon.points.length,
        horizonCoverage: horizonCoverage.level,
        targets,
        conditions,
        planInputs,
      };
    }

    return createObservingSession({
      id: createSessionId(),
      now: new Date(),
      start,
      end,
      location,
      bortleClass,
      equipment: {
        telescopeId,
        eyepieceId,
        gearConfigurationId,
        label: equipmentLabel,
        generalAssumptions: equipmentGeneral,
      },
      objectives: effectiveForm.objectives,
      minAltitude: effectiveForm.minAltitude,
      horizonPointCount: horizon.points.length,
      horizonCoverage: horizonCoverage.level,
      targets,
      conditions,
      planInputs,
    });
  };

  const ensureSession = (): ObservingSession | null => {
    const session = buildCurrentSession(activeSession);
    if (!session) return null;

    if (!activeSession) {
      save(session);
      setActiveSessionId(session.id);
    }

    return session;
  };

  const handleSave = () => {
    const session = buildCurrentSession(activeSession);
    if (!session) return;

    save(session);
    setActiveSessionId(session.id);
    setDismissedNotice(null);
  };

  const handleStatus = (objectId: string, status: SessionTargetStatus) => {
    const current = ensureSession();
    if (!current) return;

    const updated = updateSessionTarget(
      { ...current, targets },
      objectId,
      { status },
      new Date(),
    );
    save(updated);
  };

  const handleNotes = (objectId: string, notes: string) => {
    const current = ensureSession();
    if (!current) return;

    const updated = updateSessionTarget(
      { ...current, targets },
      objectId,
      { notes },
      new Date(),
    );
    save(updated);
  };

  const handleSessionNotes = (notes: string) => {
    const current = ensureSession();
    if (!current) return;

    save({ ...current, notes: notes.slice(0, 2000) });
  };

  const handleAddManual = (objectId: string) => {
    const object = astronomicalObjects.find((entry) => entry.id === objectId);
    if (!object) return;

    const current = ensureSession();
    if (!current) return;

    const blockStart = new Date(current.start);
    const blockEnd = new Date(
      blockStart.getTime() + (plan?.blockMinutes ?? 30) * 60_000,
    );
    const updated = addManualSessionTarget(
      { ...current, targets },
      object,
      blockStart,
      blockEnd,
      new Date(),
    );
    save(updated);
  };

  const handleStartObserving = () => {
    const base = ensureSession();
    if (!base) return;

    const updated = buildCurrentSession(base);
    if (!updated) return;

    save({ ...updated, status: "active" });
    setSelectedObserveTargetId(null);
    setMode("observe");
  };

  const handleComplete = () => {
    if (!activeSession) {
      setMode("history");
      return;
    }

    save({ ...activeSession, status: "completed" });
    setMode("history");
  };

  const handleOpenSession = (id: string) => {
    const session = sessions.find((entry) => entry.id === id);
    if (!session) return;

    const sessionStart = new Date(session.start);
    const hours =
      (new Date(session.end).getTime() - sessionStart.getTime()) / 3_600_000;

    setActiveSessionId(id);
    setForm({
      date: toDateInputValue(sessionStart),
      startTime: toTimeInputValue(sessionStart),
      durationHours: Math.max(0.5, Math.round(hours * 2) / 2),
      minAltitude: session.minAltitude,
      objectives:
        session.objectives.length > 0 ? session.objectives : ["any"],
    });
    setSelectedObserveTargetId(null);
    setMode(session.status === "active" ? "observe" : "plan");
  };

  const handleDelete = (id: string) => {
    remove(id);
    if (activeSessionId === id) {
      setActiveSessionId(null);
    }
  };

  const handleCompleteById = (id: string) => {
    const session = sessions.find((entry) => entry.id === id);
    if (!session) return;
    save({ ...session, status: "completed" });
  };

  const activeCount = activeSession ? activeSession.targets.length : 0;

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label="Session modes"
        className="flex gap-1 rounded-lg border border-observatory-line bg-observatory-900 p-1"
      >
        {(
          [
            { id: "plan", label: "Plan" },
            { id: "observe", label: "Observe" },
            { id: "history", label: `History (${sessions.length})` },
          ] as const
        ).map((entry) => {
          const active = mode === entry.id;

          return (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setMode(entry.id)}
              className={`min-h-11 flex-1 rounded-md px-3 text-sm font-medium transition-colors ${
                active
                  ? "bg-observatory-950 text-observatory-gold"
                  : "text-observatory-muted hover:text-observatory-text"
              }`}
            >
              {entry.label}
            </button>
          );
        })}
      </div>

      {activeSession && mode !== "history" && (
        <p className="text-xs text-observatory-muted">
          Editing saved session from{" "}
          {new Date(activeSession.start).toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
          })}{" "}
          · {sessionStatusLabel(activeSession.status)} · {activeCount} targets
        </p>
      )}

      {mode === "plan" && (
        <SessionPlanPanel
          form={effectiveForm}
          onFormChange={updateForm}
          plan={plan}
          targets={targets}
          session={activeSession}
          equipmentLabel={equipmentLabel}
          equipmentGeneral={equipmentGeneral}
          horizonCoverage={horizonCoverage}
          updateNotice={updateNotice}
          onDismissNotice={() => {
            if (!activeSession?.planInputs || !planInputs) {
              setDismissedNotice(null);
              return;
            }

            setDismissedNotice(
              `${activeSession.id}:${describePlanChanges(
                activeSession.planInputs,
                planInputs,
              ).join("|")}`,
            );
          }}
          onSave={handleSave}
          onStartObserving={handleStartObserving}
          onOpenObserve={() => setMode("observe")}
          onStatus={handleStatus}
          onAddManual={handleAddManual}
          onSessionNotes={handleSessionNotes}
          cloudSamples={cloudSamples}
        />
      )}

      {mode === "observe" &&
        (activeSession ? (
          <SessionObservePanel
            session={activeSession}
            now={now}
            location={location}
            horizon={horizon}
            onStatus={handleStatus}
            onNotes={handleNotes}
            onComplete={handleComplete}
            onBackToPlan={() => setMode("plan")}
            onSelectTarget={(objectId) => setSelectedObserveTargetId(objectId)}
            selectedTargetId={selectedObserveTargetId}
          />
        ) : (
          <div className="space-y-3">
            <p className="rounded-xl border border-observatory-line p-6 text-center text-sm text-observatory-muted">
              No session is active for this start time. Save one in Plan, or
              open a saved session in History.
            </p>
            <button
              type="button"
              onClick={() => setMode("plan")}
              className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-4 text-sm font-medium text-observatory-muted hover:text-observatory-text"
            >
              Go to Plan
            </button>
          </div>
        ))}

      {mode === "history" && (
        <SessionHistoryPanel
          sessions={sessions}
          error={error}
          onOpen={handleOpenSession}
          onDelete={handleDelete}
          onComplete={handleCompleteById}
        />
      )}
    </div>
  );
}
