import { writeFile, mkdir } from "fs/promises";
import { existsSync } from "fs";
import * as path from "path";

export enum LogLevel {
  ERROR = 0,
  WARN = 1,
  INFO = 2,
  DEBUG = 3,
  TRACE = 4,
}

export enum LogComponent {
  WORKFLOW = "workflow",
  PATH_MANAGER = "path-manager",
  CLAUDE = "claude",
  SHELL = "shell-output",
  BATCH = "batch",
  VALIDATION = "validation",
  SYSTEM = "system",
  DATA_PROCESSING = "data-processing",
  ERROR_RECOVERY = "error-recovery",
  PERFORMANCE = "performance",
  FILE_OPERATIONS = "file-operations",
}

export enum OutputFormat {
  MINIMAL = "minimal",
  SUMMARY = "summary",
  DETAILED = "detailed",
  JSON = "json",
}

export interface LogEntry {
  timestamp: Date;
  level: LogLevel;
  component: LogComponent;
  message: string;
  data?: any;
  context?: {
    workflowName?: string;
    stepName?: string;
    batchName?: string;
  };
}

export interface LoggerConfig {
  level: LogLevel;
  enabledComponents: Set<LogComponent>;
  outputFormat: OutputFormat;
  fileLogging: boolean;
  logFile?: string;
  showProgress: boolean;
  terminalOutput: boolean;
  shellLogsMode: "all" | "errors-only" | "none";
  showCommands: boolean;
}

export interface LoggerOptions {
  level?: LogLevel;
  components?: LogComponent[];
  outputFormat?: OutputFormat;
  fileLogging?: boolean;
  logFile?: string;
  showProgress?: boolean;
  terminalOutput?: boolean;
  shellLogsMode?: "all" | "errors-only" | "none";
  showCommands?: boolean;
}

export class WorkflowLogger {
  private config: LoggerConfig;
  private context: {
    workflowName?: string;
    stepName?: string;
    batchName?: string;
  } = {};
  private logFileHandle?: string;

  constructor(options: LoggerOptions = {}) {
    this.config = {
      level: options.level ?? LogLevel.INFO,
      enabledComponents: new Set(
        options.components ?? Object.values(LogComponent),
      ),
      outputFormat: options.outputFormat ?? OutputFormat.SUMMARY,
      fileLogging: options.fileLogging ?? true,
      logFile: options.logFile,
      showProgress: options.showProgress ?? true,
      terminalOutput: options.terminalOutput ?? true,
      shellLogsMode: options.shellLogsMode ?? "errors-only",
      showCommands: options.showCommands ?? false,
    };

    // Initialize log file if enabled
    if (this.config.fileLogging) {
      this.initializeLogFile().catch((error) => {
        console.error("Failed to initialize log file:", error);
        this.config.fileLogging = false; // Disable file logging if initialization fails
      });
    }
  }

  private async initializeLogFile(): Promise<void> {
    if (!this.config.logFile) {
      // Auto-generate timestamped log file
      const timestamp = new Date()
        .toISOString()
        .replace(/[:.]/g, "-")
        .slice(0, 19); // YYYY-MM-DDTHH-mm-ss
      this.config.logFile = `logs/workflow-${timestamp}.log`;
    }

    if (this.config.logFile) {
      // Ensure log directory exists
      const logDir = path.dirname(this.config.logFile);
      if (!existsSync(logDir)) {
        await mkdir(logDir, { recursive: true });
      }
      this.logFileHandle = this.config.logFile;
    }
  }

  // Context management
  setContext(context: {
    workflowName?: string;
    stepName?: string;
    batchName?: string;
  }): void {
    this.context = { ...this.context, ...context };
  }

  clearContext(): void {
    this.context = {};
  }

  // Core logging methods
  error(component: LogComponent, message: string, data?: any): void {
    this.log(LogLevel.ERROR, component, message, data);
  }

  warn(component: LogComponent, message: string, data?: any): void {
    this.log(LogLevel.WARN, component, message, data);
  }

  info(component: LogComponent, message: string, data?: any): void {
    this.log(LogLevel.INFO, component, message, data);
  }

  debug(component: LogComponent, message: string, data?: any): void {
    this.log(LogLevel.DEBUG, component, message, data);
  }

  trace(component: LogComponent, message: string, data?: any): void {
    this.log(LogLevel.TRACE, component, message, data);
  }

  // Convenience methods
  startStep(stepName: string): void {
    this.setContext({ stepName });
    this.info(LogComponent.WORKFLOW, `Starting step: ${stepName}`);
  }

  completeStep(stepName: string): void {
    this.info(LogComponent.WORKFLOW, `Completed step: ${stepName}`);
    this.setContext({ stepName: undefined });
  }

  startWorkflow(workflowName: string): void {
    this.setContext({ workflowName });
    this.info(LogComponent.WORKFLOW, `Starting workflow: ${workflowName}`);
  }

  completeWorkflow(workflowName: string): void {
    this.info(LogComponent.WORKFLOW, `Completed workflow: ${workflowName}`);
  }

  shellCommand(command: string, output?: string, error?: string): void {
    // Handle shell command logging based on configuration
    if (this.config.shellLogsMode === "none") return;

    if (this.config.showCommands) {
      this.debug(LogComponent.SHELL, `Executing command`, { command });
    }

    if (output && this.config.shellLogsMode === "all") {
      this.trace(LogComponent.SHELL, "Command output", {
        command: command.substring(0, 100),
        output: output.trim(),
      });
    }

    if (error) {
      this.error(LogComponent.SHELL, "Command error", {
        command: command.substring(0, 100),
        error: error.trim(),
      });
    }
  }

  // Progress indicators
  showProgress(
    current: number,
    total: number,
    label: string,
    statusText?: string,
  ): void {
    if (!this.config.showProgress || !this.config.terminalOutput) return;

    const percentage = Math.round((current / total) * 100);
    const bar = this.createProgressBar(percentage);
    const progress = `\r${label} ${bar} ${percentage}% ${statusText || ""}`;

    // Only show progress in terminal, not in logs
    if (this.config.terminalOutput) {
      process.stdout.write(progress);
    }
  }

  completeProgress(finalMessage?: string): void {
    if (!this.config.showProgress || !this.config.terminalOutput) return;
    process.stdout.write(`\n✅ ${finalMessage || "Complete"}\n`);
  }

  private createProgressBar(percentage: number, width: number = 20): string {
    const filled = Math.round((percentage / 100) * width);
    const empty = width - filled;
    return `[${"█".repeat(filled)}${" ".repeat(empty)}]`;
  }

  // Core logging implementation
  private log(
    level: LogLevel,
    component: LogComponent,
    message: string,
    data?: any,
  ): void {
    // Check if logging is enabled for this level and component
    if (level > this.config.level) return;
    if (!this.config.enabledComponents.has(component)) return;

    const entry: LogEntry = {
      timestamp: new Date(),
      level,
      component,
      message,
      data,
      context: { ...this.context },
    };

    // Output to terminal if enabled
    if (this.config.terminalOutput) {
      this.toTerminal(entry);
    }

    // Output to file if enabled
    if (this.config.fileLogging && this.logFileHandle) {
      this.toFile(entry);
    }
  }

  private toTerminal(entry: LogEntry): void {
    const formatted = this.formatTerminal(entry);
    if (formatted) {
      console.log(formatted);
    }
  }

  private async toFile(entry: LogEntry): Promise<void> {
    if (!this.logFileHandle) return;

    try {
      // Ensure log directory exists before writing
      const logDir = path.dirname(this.logFileHandle);
      if (!existsSync(logDir)) {
        await mkdir(logDir, { recursive: true });
      }

      const formatted = this.formatFile(entry);
      await writeFile(this.logFileHandle, formatted + "\n", { flag: "a" });
    } catch (error) {
      // Fallback to console if file logging fails
      console.error("Failed to write to log file:", error);
    }
  }

  private formatTerminal(entry: LogEntry): string | null {
    switch (this.config.outputFormat) {
      case OutputFormat.MINIMAL:
        return this.formatMinimal(entry);
      case OutputFormat.SUMMARY:
        return this.formatSummary(entry);
      case OutputFormat.DETAILED:
        return this.formatDetailed(entry);
      case OutputFormat.JSON:
        return this.formatJson(entry);
      default:
        return this.formatSummary(entry);
    }
  }

  private formatFile(entry: LogEntry): string {
    // Files always get structured format for machine readability
    return JSON.stringify({
      timestamp: entry.timestamp.toISOString(),
      level: LogLevel[entry.level],
      component: entry.component,
      message: entry.message,
      data: entry.data,
      context: entry.context,
    });
  }

  private formatMinimal(entry: LogEntry): string {
    const icon = this.getLevelIcon(entry.level);
    return `${icon} ${entry.message}`;
  }

  private formatSummary(entry: LogEntry): string {
    const icon = this.getLevelIcon(entry.level);
    const time = entry.timestamp.toTimeString().slice(0, 8);
    const component = `[${entry.component.padEnd(12)}]`;
    return `${time} ${icon} ${component} ${entry.message}`;
  }

  private formatDetailed(entry: LogEntry): string {
    const timestamp = entry.timestamp.toISOString();
    const level = LogLevel[entry.level].padEnd(5);
    const component = `[${entry.component.padEnd(12)}]`;
    const dataStr = entry.data ? ` ${JSON.stringify(entry.data)}` : "";
    const contextStr =
      entry.context && Object.keys(entry.context).length > 0
        ? ` (${Object.entries(entry.context)
            .map(([k, v]) => `${k}:${v}`)
            .join(", ")})`
        : "";
    return `[${timestamp}] ${level} ${component} ${entry.message}${dataStr}${contextStr}`;
  }

  private formatJson(entry: LogEntry): string {
    return JSON.stringify({
      timestamp: entry.timestamp.toISOString(),
      level: LogLevel[entry.level],
      component: entry.component,
      message: entry.message,
      data: entry.data,
      context: entry.context,
    });
  }

  private getLevelIcon(level: LogLevel): string {
    switch (level) {
      case LogLevel.ERROR:
        return "❌";
      case LogLevel.WARN:
        return "⚠️";
      case LogLevel.INFO:
        return "ℹ️";
      case LogLevel.DEBUG:
        return "🔍";
      case LogLevel.TRACE:
        return "🔬";
      default:
        return "•";
    }
  }

  // Configuration updates
  updateConfig(options: Partial<LoggerOptions>): void {
    if (options.level !== undefined) this.config.level = options.level;
    if (options.components !== undefined)
      this.config.enabledComponents = new Set(options.components);
    if (options.outputFormat !== undefined)
      this.config.outputFormat = options.outputFormat;
    if (options.fileLogging !== undefined)
      this.config.fileLogging = options.fileLogging;
    if (options.showProgress !== undefined)
      this.config.showProgress = options.showProgress;
    if (options.terminalOutput !== undefined)
      this.config.terminalOutput = options.terminalOutput;
    if (options.shellLogsMode !== undefined)
      this.config.shellLogsMode = options.shellLogsMode;
    if (options.showCommands !== undefined)
      this.config.showCommands = options.showCommands;
  }

  // Utility methods
  getConfig(): LoggerConfig {
    return { ...this.config };
  }

  isEnabled(level: LogLevel, component: LogComponent): boolean {
    return (
      level <= this.config.level && this.config.enabledComponents.has(component)
    );
  }
}

// Utility functions for parsing CLI options
export function parseLogLevel(levelString?: string): LogLevel | null {
  if (!levelString || typeof levelString !== "string") {
    return null;
  }

  const level = levelString.toUpperCase();
  switch (level) {
    case "ERROR":
      return LogLevel.ERROR;
    case "WARN":
      return LogLevel.WARN;
    case "INFO":
      return LogLevel.INFO;
    case "DEBUG":
      return LogLevel.DEBUG;
    case "TRACE":
      return LogLevel.TRACE;
    default:
      return null;
  }
}

export function parseLogComponents(componentsString?: string): LogComponent[] {
  if (!componentsString || typeof componentsString !== "string") {
    return [];
  }

  return componentsString
    .split(",")
    .map((c) => c.trim())
    .filter((c) => c.length > 0)
    .map((c) => {
      const component = Object.values(LogComponent).find((comp) => comp === c);
      if (!component) {
        // Return null instead of throwing an error, filter out later
        return null;
      }
      return component;
    })
    .filter((c): c is LogComponent => c !== null);
}

export function parseOutputFormat(formatString?: string): OutputFormat | null {
  if (!formatString || typeof formatString !== "string") {
    return null;
  }

  const format = formatString.toLowerCase() as OutputFormat;
  if (!Object.values(OutputFormat).includes(format)) {
    return null;
  }
  return format;
}

// Global logger instance (singleton pattern)
let globalLogger: WorkflowLogger | null = null;

export function getLogger(): WorkflowLogger {
  if (!globalLogger) {
    globalLogger = new WorkflowLogger();
  }
  return globalLogger;
}

export function initializeLogger(options: LoggerOptions): WorkflowLogger {
  globalLogger = new WorkflowLogger(options);
  return globalLogger;
}
