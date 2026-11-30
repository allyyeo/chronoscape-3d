import { db } from './database';
import { buildSampleDataset, DEFAULT_DOMAINS, DEFAULT_SETTINGS } from './defaults';
import type { ExportPayload, LifeDomain, Project, TaskItem, TimeBlock, UserSettings } from '../types/models';

export interface AppSnapshot {
  domains: LifeDomain[];
  projects: Project[];
  tasks: TaskItem[];
  blocks: TimeBlock[];
  settings: UserSettings;
}

/**
 * Clean Repository Layer over IndexedDB.
 * Designed so a future Cloud Sync adapter (Supabase / Firebase) can plug in seamlessly.
 */
export const repository = {
  async loadAll(): Promise<AppSnapshot> {
    const [domains, projects, tasks, blocks, existingSettings] = await Promise.all([
      db.domains.toArray(),
      db.projects.toArray(),
      db.tasks.toArray(),
      db.blocks.toArray(),
      db.settings.get('singleton'),
    ]);

    let finalDomains = domains;
    if (finalDomains.length === 0) {
      await db.domains.bulkPut(DEFAULT_DOMAINS);
      finalDomains = DEFAULT_DOMAINS;
    }

    let finalSettings = existingSettings;
    if (!finalSettings) {
      await db.settings.put(DEFAULT_SETTINGS);
      finalSettings = DEFAULT_SETTINGS;
    }

    return {
      domains: finalDomains,
      projects,
      tasks,
      blocks,
      settings: finalSettings,
    };
  },

  async saveDomain(domain: LifeDomain): Promise<void> {
    await db.domains.put(domain);
  },

  async deleteDomain(id: string): Promise<void> {
    await db.domains.delete(id);
  },

  async saveProject(project: Project): Promise<void> {
    await db.projects.put(project);
  },

  async deleteProject(id: string): Promise<void> {
    await db.projects.delete(id);
  },

  async saveTask(task: TaskItem): Promise<void> {
    await db.tasks.put(task);
  },

  async deleteTask(id: string): Promise<void> {
    await db.tasks.delete(id);
  },

  async saveBlock(block: TimeBlock): Promise<void> {
    await db.blocks.put(block);
  },

  async saveBlocksBulk(blocks: TimeBlock[]): Promise<void> {
    await db.blocks.bulkPut(blocks);
  },

  async deleteBlock(id: string): Promise<void> {
    await db.blocks.delete(id);
  },

  async saveSettings(settings: UserSettings): Promise<void> {
    await db.settings.put(settings);
  },

  async loadSampleWeek(): Promise<AppSnapshot> {
    const sample = buildSampleDataset(new Date());
    await db.transaction('rw', db.domains, db.projects, db.tasks, db.blocks, async () => {
      await db.domains.bulkPut(sample.domains);
      await db.projects.bulkPut(sample.projects);
      await db.tasks.bulkPut(sample.tasks);
      await db.blocks.bulkPut(sample.blocks);
    });
    return this.loadAll();
  },

  async resetAllData(): Promise<AppSnapshot> {
    await db.transaction('rw', db.domains, db.projects, db.tasks, db.blocks, async () => {
      await db.projects.clear();
      await db.tasks.clear();
      await db.blocks.clear();
      await db.domains.clear();
      await db.domains.bulkPut(DEFAULT_DOMAINS);
    });
    return this.loadAll();
  },

  async exportJSON(): Promise<ExportPayload> {
    const snap = await this.loadAll();
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      ...snap,
    };
  },

  async importJSON(payload: ExportPayload): Promise<AppSnapshot> {
    if (!payload || payload.version !== 1 || !Array.isArray(payload.blocks)) {
      throw new Error('Invalid ChronoScape backup file format.');
    }
    await db.transaction('rw', db.domains, db.projects, db.tasks, db.blocks, db.settings, async () => {
      await db.domains.clear();
      await db.projects.clear();
      await db.tasks.clear();
      await db.blocks.clear();
      if (payload.domains?.length) await db.domains.bulkPut(payload.domains);
      if (payload.projects?.length) await db.projects.bulkPut(payload.projects);
      if (payload.tasks?.length) await db.tasks.bulkPut(payload.tasks);
      if (payload.blocks?.length) await db.blocks.bulkPut(payload.blocks);
      if (payload.settings) await db.settings.put({ ...DEFAULT_SETTINGS, ...payload.settings, id: 'singleton' });
    });
    return this.loadAll();
  },
};
