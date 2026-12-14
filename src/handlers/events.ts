import { readdir } from 'node:fs/promises';

export type EventHandler = {
  name: string;
  once?: boolean;
  execute: (...args: unknown[]) => unknown | Promise<unknown>;
};

const EVENTS_DIR = new URL('../events/', import.meta.url);

export async function loadEventHandlers(): Promise<EventHandler[]> {
  const entries = await readdir(EVENTS_DIR, { withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile() && /\.(js|ts)$/.test(entry.name) && !entry.name.endsWith('.d.ts'))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  const modules = await Promise.all(files.map(async (fileName) => {
    const moduleUrl = new URL(fileName, EVENTS_DIR);
    const module = await import(moduleUrl.href);
    return (module.default ?? module) as EventHandler;
  }));

  return modules.filter(Boolean);
}

export async function runEvent(name: string, ...args: unknown[]): Promise<unknown> {
  const handlers = await loadEventHandlers();
  const handler = handlers.find((entry) => entry.name === name);
  if (!handler) return null;
  return await handler.execute(...args);
}
