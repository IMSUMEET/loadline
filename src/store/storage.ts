import type { ProjectDocument } from '../engine';

export interface StorageAdapter {
  load(): ProjectDocument | null;
  save(doc: ProjectDocument): void;
  clear(): void;
}

const STORAGE_KEY = 'loadline.workspace.v6';

export class LocalStorageAdapter implements StorageAdapter {
  load(): ProjectDocument | null {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as ProjectDocument;
      if (parsed && parsed.version === 6 && Array.isArray(parsed.nodes) && Array.isArray(parsed.edges)) {
        return {
          ...parsed,
          annotations: Array.isArray(parsed.annotations) ? parsed.annotations : [],
        };
      }
      return null;
    } catch {
      return null;
    }
  }

  save(doc: ProjectDocument): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(doc));
    } catch {
      // Ignore quota errors
    }
  }

  clear(): void {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
}

export const defaultStorageAdapter: StorageAdapter = new LocalStorageAdapter();
