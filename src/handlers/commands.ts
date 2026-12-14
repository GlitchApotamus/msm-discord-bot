import { readdir } from 'node:fs/promises';

export type CommandHandler = {
  name: string;
  data?: unknown;
  build?: (...args: unknown[]) => unknown;
  execute: (...args: unknown[]) => unknown | Promise<unknown>;
};

const COMMANDS_DIR = new URL('../commands/', import.meta.url);

export async function loadCommandHandlers(): Promise<CommandHandler[]> {
  const entries = await readdir(COMMANDS_DIR, { withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile() && /\.(js|ts)$/.test(entry.name) && !entry.name.endsWith('.d.ts'))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  const modules = await Promise.all(files.map(async (fileName) => {
    const moduleUrl = new URL(fileName, COMMANDS_DIR);
    const module = await import(moduleUrl.href);
    return (module.default ?? module) as CommandHandler;
  }));

  return modules.filter(Boolean);
}

export async function runCommand(name: string, ...args: unknown[]): Promise<unknown> {
  const handlers = await loadCommandHandlers();
  const handler = handlers.find((entry) => entry.name === name);
  if (!handler) return null;
  return await handler.execute(...args);
}
