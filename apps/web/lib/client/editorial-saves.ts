'use client';

import { useMemo, useSyncExternalStore } from 'react';

const STORAGE_KEY = 'cp_editorial_saved';
const CHANGE_EVENT = 'cp-editorial-saved';

function subscribe(callback: () => void) {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) callback();
  };
  window.addEventListener('storage', handleStorage);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

function getSnapshot() {
  return window.localStorage.getItem(STORAGE_KEY) ?? '[]';
}

function getServerSnapshot() {
  return '[]';
}

export function useEditorialSavedShows(): Set<string> {
  const stored = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return useMemo(() => {
    try {
      return new Set(JSON.parse(stored) as string[]);
    } catch {
      return new Set<string>();
    }
  }, [stored]);
}

export function toggleEditorialSavedShow(id: string) {
  let saved: string[] = [];
  try {
    saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]') as string[];
  } catch {
    saved = [];
  }
  const next = new Set(saved);
  if (next.has(id)) next.delete(id); else next.add(id);
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...next]));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}
