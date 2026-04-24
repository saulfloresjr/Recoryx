import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

const CURRENT_VERSION = 1;

export interface TraceEvent {
  id: string;
  subjectId: string;
  subjectType: "workflow" | "agent";
  type: string;
  timestamp: string;
  payload: Record<string, unknown>;
}

interface TraceStore {
  version: number;
  updatedAt: string;
  events: TraceEvent[];
}

function emptyStore(): TraceStore {
  return {
    version: CURRENT_VERSION,
    updatedAt: new Date().toISOString(),
    events: [],
  };
}

async function loadTraceStore(path: string): Promise<TraceStore> {
  try {
    const raw = await readFile(path, "utf-8");
    const parsed = JSON.parse(raw) as TraceStore;
    if (parsed.version !== CURRENT_VERSION || !Array.isArray(parsed.events)) {
      return emptyStore();
    }

    return parsed;
  } catch {
    return emptyStore();
  }
}

async function saveTraceStore(path: string, store: TraceStore): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(store, null, 2), "utf-8");
}

function createId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function appendTraceEvent(
  tracesPath: string,
  input: Omit<TraceEvent, "id" | "timestamp">
): Promise<TraceEvent> {
  const store = await loadTraceStore(tracesPath);
  const event: TraceEvent = {
    id: createId(),
    timestamp: new Date().toISOString(),
    ...input,
  };

  await saveTraceStore(tracesPath, {
    version: CURRENT_VERSION,
    updatedAt: event.timestamp,
    events: [...store.events, event],
  });

  return event;
}

export async function listTraceEvents(
  tracesPath: string,
  subjectId: string
): Promise<TraceEvent[]> {
  const store = await loadTraceStore(tracesPath);
  return store.events.filter((event) => event.subjectId === subjectId);
}

export function createTraceSubjectId(prefix: "agent" | "workflow"): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
