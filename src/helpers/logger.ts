type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_ORDER: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const ANSI = {
  reset: '\u001b[0m',
  dim: '\u001b[2m',
  cyan: '\u001b[36m',
  blue: '\u001b[34m',
  yellow: '\u001b[33m',
  red: '\u001b[31m',
};

const LEVEL_COLORS: Record<LogLevel, string> = {
  debug: ANSI.cyan,
  info: ANSI.blue,
  warn: ANSI.yellow,
  error: ANSI.red,
};

const CURRENT_LEVEL = (() => {
  const value = (process.env.LOG_LEVEL ?? 'info').trim().toLowerCase();
  return LEVEL_ORDER[value as LogLevel] ? value as LogLevel : 'info';
})();

function shouldLog(level: LogLevel): boolean {
  return LEVEL_ORDER[level] >= LEVEL_ORDER[CURRENT_LEVEL];
}

function formatTimestamp(date = new Date()): string {
  return date.toISOString();
}

export class Logger {
  static from(target?: { logger?: Logger } | null): Logger {
    if (target && 'logger' in target && target.logger instanceof Logger) {
      return target.logger;
    }
    return new Logger();
  }

  constructor() { }

  private write(level: LogLevel, scope: string, ...args: unknown[]): void {
    if (!shouldLog(level)) return;

    const color = LEVEL_COLORS[level] ?? ANSI.dim;
    const timestamp = `${ANSI.dim}[${formatTimestamp()}]${ANSI.reset}`;
    const levelLabel = `${color}${level.toUpperCase()}${ANSI.reset}`;
    const prefix = `${timestamp} ${levelLabel} [${scope}]`;
    const method = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
    method(prefix, ...args);
  }

  debug(scope: string, ...args: unknown[]): void { this.write('debug', scope, ...args); }
  info(scope: string, ...args: unknown[]): void { this.write('info', scope, ...args); }
  warn(scope: string, ...args: unknown[]): void { this.write('warn', scope, ...args); }
  error(scope: string, ...args: unknown[]): void { this.write('error', scope, ...args); }
}

export function createLogger(_scope: string): Logger {
  return new Logger();
}

export const logger = new Logger();
export default logger;

