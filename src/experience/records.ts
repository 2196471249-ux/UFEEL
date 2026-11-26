import { ufStore } from '../storage';

export const UF_LAYERS = [
  { id: 'about', name: '关于我' },
  { id: 'people', name: '重要的人' },
  { id: 'ongoing', name: '正在经历' },
  { id: 'prefer', name: '偏好' },
] as const;

type Layer = (typeof UF_LAYERS)[number]['id'];

interface StoredMemory {
  id: string;
  at: number;
  text: string;
  layer: Layer;
  sourceId: number | null;
}

interface StoredRecord {
  t: number;
  day: string;
  story: string;
  text: string;
  reply: string;
  flag: { crisis?: boolean; pii?: string[] } | null;
}

function records() {
  const stored = ufStore.get<StoredRecord[]>('records', []);
  return Array.isArray(stored) ? stored : [];
}

export function modelRecords() {
  return records().filter(record => !record.flag);
}

export function ufMemories() {
  const stored = ufStore.get<StoredMemory[]>('memories', []);
  return Array.isArray(stored) ? stored : [];
}

export function modelMemories() {
  const blocked = new Set(records().filter(record => record.flag).map(record => record.t));
  return ufMemories().filter(memory => memory.sourceId === null || !blocked.has(memory.sourceId));
}

export function ufRemoveMemory(id: string) {
  return ufStore.set('memories', ufMemories().filter(memory => memory.id !== id));
}

export function ufSetRemember(sourceId: number, on: boolean, layer: Layer = 'about') {
  const memories = ufMemories();
  const others = memories.filter(memory => memory.sourceId !== sourceId);
  if (!on) return ufStore.set('memories', others);

  const record = records().find(entry => entry.t === sourceId);
  if (!record || record.flag) return false;
  const existing = memories.find(memory => memory.sourceId === sourceId);
  const now = Date.now();
  const entry = {
    id: existing?.id ?? 'm' + now.toString(36) + Math.random().toString(36).slice(2, 6),
    at: existing?.at ?? now,
    text: record.text.slice(0, 400),
    layer,
    sourceId,
  };
  return ufStore.set('memories', [entry, ...others]);
}

export function saveRecord(text: string, day: string, reply = '', flag: StoredRecord['flag'] = null) {
  const entries = records();
  let t = Date.now();
  for (const entry of entries) if (entry.t === t) t++;
  entries.push({ t, day, story: ufStore.get('storyDay', day), text, reply, flag });
  return ufStore.set('records', entries);
}

export function logFail(operation: string, error: unknown) {
  const name = error instanceof Error ? error.name : 'Error';
  console.warn('[UFEEL] ' + operation, name);
}
