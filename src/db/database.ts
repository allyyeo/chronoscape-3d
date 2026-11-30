import Dexie, { type Table } from 'dexie';
import type { LifeDomain, Project, TaskItem, TimeBlock, UserSettings } from '../types/models';

export class ChronoScapeDB extends Dexie {
  domains!: Table<LifeDomain, string>;
  projects!: Table<Project, string>;
  tasks!: Table<TaskItem, string>;
  blocks!: Table<TimeBlock, string>;
  settings!: Table<UserSettings, string>;

  constructor() {
    super('ChronoScape3DDB');
    this.version(1).stores({
      domains: 'id, name',
      projects: 'id, domainId, deadline',
      tasks: 'id, domainId, projectId, completed',
      blocks: 'id, date, domainId, projectId, externalCalendarId',
      settings: 'id',
    });
  }
}

export const db = new ChronoScapeDB();
