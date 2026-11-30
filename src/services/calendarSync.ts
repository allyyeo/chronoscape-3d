import type { TimeBlock } from '../types/models';
import { createId, parseDateKey, toDateKey } from '../utils/dateUtils';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toICSDateTime(dateKey: string, minutes: number): string {
  const d = parseDateKey(dateKey);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}T${pad2(h)}${pad2(m)}00`;
}

function escapeICS(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

/** Exports TimeBlocks to standard .ics (iCalendar) format compatible with Google Calendar & Apple Calendar. */
export function exportBlocksToICS(blocks: TimeBlock[]): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ChronoScape 3D//Personal Time Manager//EN',
    'CALSCALE:GREGORIAN',
  ];

  for (const b of blocks) {
    const start = b.actualStartMin ?? b.plannedStartMin;
    const end = b.actualEndMin ?? b.plannedEndMin;
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${b.id}@chronoscape3d`);
    lines.push(`DTSTART:${toICSDateTime(b.date, start)}`);
    lines.push(`DTEND:${toICSDateTime(b.date, Math.max(start + 15, end))}`);
    lines.push(`SUMMARY:${escapeICS(b.title)}`);
    if (b.notes) {
      lines.push(`DESCRIPTION:${escapeICS(b.notes)}`);
    }
    lines.push(`CATEGORIES:${b.kind.toUpperCase()}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

function parseICSDate(raw: string): { dateKey: string; minutes: number } | null {
  // Supports YYYYMMDDTHHMMSS or YYYYMMDDTHHMMSSZ
  const clean = raw.trim().replace(/^.*:/, '');
  const match = clean.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})/);
  if (!match) return null;
  const [, y, mo, d, h, mi] = match;
  if (clean.endsWith('Z')) {
    const utc = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi)));
    return {
      dateKey: toDateKey(utc),
      minutes: utc.getHours() * 60 + utc.getMinutes(),
    };
  }
  return {
    dateKey: `${y}-${mo}-${d}`,
    minutes: Number(h) * 60 + Number(mi),
  };
}

/** Parses an uploaded .ics file into TimeBlocks. */
export function parseICSToBlocks(icsText: string, defaultDomainId: string): TimeBlock[] {
  const blocks: TimeBlock[] = [];
  const events = icsText.split('BEGIN:VEVENT').slice(1);

  for (const rawEvent of events) {
    const body = rawEvent.split('END:VEVENT')[0];
    const lines = body.replace(/\r\n /g, '').split(/\r?\n/);

    let summary = 'Imported Event';
    let dtStart = '';
    let dtEnd = '';
    let uid = '';
    let description = '';

    for (const line of lines) {
      if (line.startsWith('SUMMARY')) summary = line.slice(line.indexOf(':') + 1).replace(/\\,/g, ',');
      else if (line.startsWith('DTSTART')) dtStart = line.slice(line.indexOf(':') + 1);
      else if (line.startsWith('DTEND')) dtEnd = line.slice(line.indexOf(':') + 1);
      else if (line.startsWith('UID')) uid = line.slice(line.indexOf(':') + 1);
      else if (line.startsWith('DESCRIPTION')) description = line.slice(line.indexOf(':') + 1);
    }

    const start = parseICSDate(dtStart);
    const end = parseICSDate(dtEnd);
    if (!start) continue;

    const endMin = end && end.dateKey === start.dateKey && end.minutes > start.minutes
      ? end.minutes
      : Math.min(1440, start.minutes + 60);

    blocks.push({
      id: createId('ics'),
      title: summary,
      domainId: defaultDomainId,
      date: start.dateKey,
      plannedStartMin: start.minutes,
      plannedEndMin: endMin,
      kind: 'productive',
      reviewStatus: 'pending',
      notes: description || undefined,
      externalCalendarId: uid || undefined,
    });
  }

  return blocks;
}

/** Splits a single CSV line respecting quoted fields. */
function splitCSVLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseFlexibleTime(str: string, fallbackMin: number): number {
  const m = str.match(/(\d{1,2}):(\d{2})\s*(am|pm)?/i);
  if (!m) return fallbackMin;
  let h = Number(m[1]);
  const min = Number(m[2]);
  const ampm = m[3]?.toLowerCase();
  if (ampm === 'pm' && h < 12) h += 12;
  if (ampm === 'am' && h === 12) h = 0;
  return Math.max(0, Math.min(1440, h * 60 + min));
}

function parseFlexibleDate(raw: string): string | null {
  const iso = raw.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const slash = raw.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (slash) {
    return `${slash[3]}-${String(Number(slash[1])).padStart(2, '0')}-${String(Number(slash[2])).padStart(2, '0')}`;
  }
  const parsed = Date.parse(raw.replace(/→.*$/, '').trim());
  if (!Number.isNaN(parsed)) {
    return toDateKey(new Date(parsed));
  }
  return null;
}

/**
 * Universal CSV importer for Notion Databases/Calendars, Microsoft Outlook CSV exports,
 * and standard spreadsheet schedules.
 */
export function parseCSVToBlocks(
  csvText: string,
  defaultDomainId: string,
  sourceTag: 'notion' | 'microsoft' | 'csv' = 'csv',
): { blocks: TimeBlock[]; detectedCaseNames: string[] } {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return { blocks: [], detectedCaseNames: [] };

  const headers = splitCSVLine(lines[0]).map((h) => h.toLowerCase());
  const findCol = (candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h.includes(c)));

  const titleCol = findCol(['subject', 'title', 'name', 'event', 'task']);
  const dateCol = findCol(['start date', 'date', 'when', 'day']);
  const startTimeCol = findCol(['start time', 'start']);
  const endTimeCol = findCol(['end time', 'end']);
  const notesCol = findCol(['description', 'notes', 'summary', 'memo']);
  const stageCol = findCol(['status', 'stage', 'outcome']);
  const caseCol = findCol(['project', 'client', 'case', 'deal', 'category']);

  const blocks: TimeBlock[] = [];
  const caseSet = new Set<string>();

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCSVLine(lines[i]);
    const title = (titleCol >= 0 ? cols[titleCol] : cols[0])?.trim();
    if (!title) continue;

    const rawDate = (dateCol >= 0 ? cols[dateCol] : cols[1]) ?? '';
    const dateKey = parseFlexibleDate(rawDate) ?? toDateKey(new Date());

    // Handle Notion date ranges like "Nov 30, 2026 9:00 AM → 10:30 AM"
    let startMin = 9 * 60;
    let endMin = 10 * 60;
    if (rawDate.includes('→')) {
      const [left, right] = rawDate.split('→');
      startMin = parseFlexibleTime(left, 9 * 60);
      endMin = Math.max(startMin + 30, parseFlexibleTime(right, startMin + 60));
    } else {
      const sRaw = startTimeCol >= 0 ? cols[startTimeCol] : rawDate;
      const eRaw = endTimeCol >= 0 ? cols[endTimeCol] : '';
      startMin = parseFlexibleTime(sRaw ?? '', 9 * 60);
      endMin = eRaw
        ? Math.max(startMin + 15, parseFlexibleTime(eRaw, startMin + 60))
        : Math.min(1440, startMin + 60);
    }

    const notes = notesCol >= 0 ? cols[notesCol]?.trim() : undefined;
    const outcome = stageCol >= 0 ? cols[stageCol]?.trim() : undefined;
    const caseName = caseCol >= 0 ? cols[caseCol]?.trim() : undefined;
    if (caseName) caseSet.add(caseName);

    blocks.push({
      id: createId(sourceTag),
      title: caseName && !title.toLowerCase().includes(caseName.toLowerCase()) ? `${caseName} · ${title}` : title,
      domainId: defaultDomainId,
      date: dateKey,
      plannedStartMin: startMin,
      plannedEndMin: endMin,
      kind: 'productive',
      reviewStatus: 'pending', // queued for Human Review!
      outcome: outcome || 'Imported',
      notes: notes || `Imported from ${sourceTag.toUpperCase()} — ready for Human Review`,
    });
  }

  return { blocks, detectedCaseNames: Array.from(caseSet) };
}

// --- Client-Side Google Calendar OAuth Two-Way Sync ---

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: { access_token?: string; error?: string }) => void;
          }) => { requestAccessToken: () => void };
        };
      };
    };
  }
}

async function loadGoogleIdentityScript(): Promise<void> {
  if (window.google?.accounts?.oauth2) return;
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Google Identity Services script.'));
    document.head.appendChild(script);
  });
}

async function requestGoogleAccessToken(clientId: string): Promise<string> {
  await loadGoogleIdentityScript();
  return new Promise((resolve, reject) => {
    if (!window.google?.accounts?.oauth2) {
      reject(new Error('Google OAuth2 client unavailable.'));
      return;
    }
    const tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: 'https://www.googleapis.com/auth/calendar.events',
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(new Error(response.error ?? 'Google authorization cancelled.'));
        } else {
          resolve(response.access_token);
        }
      },
    });
    tokenClient.requestAccessToken();
  });
}

export interface GoogleSyncResult {
  pulledBlocks: TimeBlock[];
  pushedCount: number;
}

/** Performs client-side two-way sync with the user's primary Google Calendar for the active week. */
export async function syncWithGoogleCalendar(
  clientId: string,
  weekStart: string,
  weekEnd: string,
  localBlocks: TimeBlock[],
  defaultDomainId: string,
): Promise<GoogleSyncResult> {
  const token = await requestGoogleAccessToken(clientId);
  const timeMin = new Date(`${weekStart}T00:00:00`).toISOString();
  const timeMax = new Date(`${weekEnd}T23:59:59`).toISOString();

  // 1. Pull remote events
  const listRes = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!listRes.ok) {
    throw new Error(`Google Calendar pull failed (${listRes.status}).`);
  }
  const data = (await listRes.json()) as {
    items?: Array<{
      id: string;
      summary?: string;
      description?: string;
      start?: { dateTime?: string };
      end?: { dateTime?: string };
    }>;
  };

  const existingExternalIds = new Set(localBlocks.map((b) => b.externalCalendarId).filter(Boolean));
  const pulledBlocks: TimeBlock[] = [];

  for (const item of data.items ?? []) {
    if (!item.start?.dateTime || !item.end?.dateTime) continue;
    if (existingExternalIds.has(item.id)) continue;

    const startDt = new Date(item.start.dateTime);
    const endDt = new Date(item.end.dateTime);
    const dateKey = toDateKey(startDt);
    const startMin = startDt.getHours() * 60 + startDt.getMinutes();
    const endMin = Math.max(startMin + 15, endDt.getHours() * 60 + endDt.getMinutes());

    pulledBlocks.push({
      id: createId('gcal'),
      title: item.summary || 'Google Calendar Event',
      domainId: defaultDomainId,
      date: dateKey,
      plannedStartMin: startMin,
      plannedEndMin: Math.min(1440, endMin),
      kind: 'productive',
      reviewStatus: 'pending',
      notes: item.description,
      externalCalendarId: item.id,
    });
  }

  // 2. Push local blocks that aren't yet synced
  let pushedCount = 0;
  const toPush = localBlocks.filter(
    (b) => !b.externalCalendarId && b.date >= weekStart && b.date <= weekEnd && b.kind !== 'wasted',
  );

  for (const block of toPush) {
    const startDt = parseDateKey(block.date);
    startDt.setMinutes(block.plannedStartMin);
    const endDt = parseDateKey(block.date);
    endDt.setMinutes(block.plannedEndMin);

    const pushRes = await fetch(
      'https://www.googleapis.com/calendar/v3/calendars/primary/events',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          summary: block.title,
          description: block.notes ?? 'Scheduled via ChronoScape 3D',
          start: { dateTime: startDt.toISOString() },
          end: { dateTime: endDt.toISOString() },
        }),
      },
    );
    if (pushRes.ok) {
      const created = (await pushRes.json()) as { id?: string };
      if (created.id) {
        block.externalCalendarId = created.id;
        pushedCount += 1;
      }
    }
  }

  return { pulledBlocks, pushedCount };
}
