#!/usr/bin/env tsx

import { readFile, writeFile } from "fs/promises";
import { existsSync } from "fs";
import { exec } from "child_process";
import { promisify } from "util";
import * as yaml from "js-yaml";
import { runClaude } from "./standalone-run-claude.js";
import { preparePrompt } from "./prepare-prompt.js";
import { setupClaudeCodeSettings } from "./standalone-setup-claude-code-settings.js";
import { validateEnvironmentVariables } from "./validate-env.js";
import { UniversalPathManager } from "./utils/universal-path-manager.js";
import {
  WorkflowConfigValidator,
  ValidationError,
} from "./utils/path-validation.js";
import {
  WorkflowLogger,
  LogLevel,
  LogComponent,
  OutputFormat,
  parseLogLevel,
  parseLogComponents,
  parseOutputFormat,
  initializeLogger,
} from "./utils/logger.js";

const execAsync = promisify(exec);

interface WorkflowStep {
  name: string;
  type: "claude" | "shell";
  description?: string;
  prompt?: string;
  commands?: string[];
  tools?: {
    allowed?: string[];
    disallowed?: string[];
  };
  inputs?: Array<{
    step: string;
    output: string;
  }>;
  outputs?: Array<{
    name: string;
    format: string;
    file: string;
  }>;
}

interface WorkflowConfig {
  name: string;
  description?: string;
  version?: string;
  config?: {
    timeout?: number;
    retry_attempts?: number;
    vertex_ai?: {
      project_id?: string;
      region?: string;
      base_url?: string;
    };
  };
  steps: WorkflowStep[];
  triggers?: any;
  notifications?: any;
  cleanup?: any;
}

// Legacy ProjectConfig for backward compatibility
interface LegacyProjectConfig {
  name: string;
  target_dir: string;
  output_dir: string;
  workflow?: string;
  config?: {
    timeout?: number;
    custom_params?: Record<string, string>;
  };
}

// New clean workflow-focused structure
interface WorkflowItem {
  name: string;
  workflow: string;
  output_subdir: string;
  timeout?: number;
  custom_params?: Record<string, string>;
}

interface CleanBatchConfig {
  name: string;
  description?: string;
  target: {
    name: string;
    source_dir: string;
    output_base: string;
  };
  execution: {
    parallel?: boolean;
    timeout_default?: number;
  };
  workflows: WorkflowItem[];
}

// Legacy batch config for backward compatibility
interface LegacyBatchConfig {
  name: string;
  description?: string;
  defaults: {
    output_base?: string;
    workflow: string;
    parallel?: boolean;
    timestamp_format?: string;
  };
  projects: LegacyProjectConfig[];
  templates?: Record<string, any>;
}

// Union type for batch configs
type BatchConfig = CleanBatchConfig | LegacyBatchConfig;

// Type guards
function isCleanBatchConfig(config: BatchConfig): config is CleanBatchConfig {
  return "target" in config && "workflows" in config;
}

function isLegacyBatchConfig(config: BatchConfig): config is LegacyBatchConfig {
  return "projects" in config && "defaults" in config;
}

interface CLIOptions {
  workflow?: string;
  target?: string;
  output?: string;
  config?: string;
  batch?: string;
  parallel?: boolean;
  timeout?: number;
  help?: boolean;
  list?: boolean;
  // Logging options
  logLevel?: string;
  quiet?: boolean;
  verbose?: boolean;
  silent?: boolean;
  logComponents?: string;
  excludeLogs?: string;
  outputFormat?: string;
  logFile?: string;
  noFileLog?: boolean;
  showProgress?: boolean;
  shellLogs?: string;
  showCommands?: boolean;
}

class EnhancedWorkflowRunner {
  private config: WorkflowConfig;
  private workingDir: string;
  private outputDir: string;
  private explicitOutputDir?: string;
  private stepOutputs: Map<string, Map<string, string>> = new Map();
  private customParams: Record<string, string>;
  private pathManager: UniversalPathManager;
  private runLogPath: string;
  private logger: WorkflowLogger;

  constructor(
    config: WorkflowConfig,
    workingDir: string = process.cwd(),
    outputDir?: string,
    customParams: Record<string, string> = {},
    logger?: WorkflowLogger,
  ) {
    // SIMPLIFIED: Support explicit output directory for full path control
    this.explicitOutputDir = outputDir;

    // STRICT: Validate workflow config before proceeding
    const validator = new WorkflowConfigValidator();
    const validation = validator.validateConfig(config);
    if (validation.hasCriticalIssues()) {
      throw new ValidationError(
        `Workflow configuration validation failed: ${validation.getSummary()}`,
        validation,
      );
    }

    // Initialize logger (use provided or get global instance)
    this.logger = logger || new WorkflowLogger();

    // Show warnings but continue
    if (validation.hasWarnings()) {
      this.logger.warn(
        LogComponent.VALIDATION,
        "Workflow configuration warnings detected",
      );
      validation.warnings.forEach((warning) => {
        this.logger.warn(
          LogComponent.VALIDATION,
          `${warning.code}: ${warning.message}`,
          {
            suggestion: warning.suggestion,
          },
        );
      });
    }

    this.config = config;
    this.workingDir = workingDir;
    this.customParams = customParams;

    // Initialize Universal Path Manager
    this.pathManager = new UniversalPathManager(workingDir);
    this.outputDir = this.pathManager.getWorkflowOutputDir(
      config.name,
      this.explicitOutputDir,
    );

    // Initialize run log path in output directory (not hidden files)
    this.runLogPath = this.pathManager.getConsolidatedRunLogPath(
      this.outputDir,
    );
  }

  async run(): Promise<void> {
    this.logger.startWorkflow(this.config.name);
    this.logger.debug(
      LogComponent.WORKFLOW,
      `Description: ${this.config.description || "N/A"}`,
    );
    this.logger.debug(
      LogComponent.WORKFLOW,
      `Working directory: ${this.workingDir}`,
    );
    this.logger.debug(
      LogComponent.WORKFLOW,
      `Output directory: ${this.outputDir}`,
    );

    // Validate and change to working directory for execution
    const originalCwd = process.cwd();

    // Ensure output directory exists using Path Manager
    await this.pathManager.ensureDirectoryExists(this.outputDir);

    // Set Universal Path Manager environment variables
    this.setupUniversalPaths();

    // Log run start to output directory
    await this.logToRunLog(
      `🚀 Starting workflow: ${this.config.name} at ${new Date().toISOString()}`,
    );

    // Warn about deprecated environment variables
    if (process.env.OUTPUT_DIR) {
      this.logger.warn(
        LogComponent.SYSTEM,
        "OUTPUT_DIR environment variable is deprecated. Use WORKFLOW_OUTPUT_DIR instead.",
      );
    }

    // Set custom parameters as environment variables
    for (const [key, value] of Object.entries(this.customParams)) {
      process.env[key] = value;
    }

    // Validate environment variables
    try {
      await validateEnvironmentVariables();
    } catch (error) {
      this.logger.warn(
        LogComponent.SYSTEM,
        `Environment validation warning: ${error}`,
      );
    }

    // Set up Claude Code settings
    await setupClaudeCodeSettings();

    // Check if working directory exists
    if (!existsSync(this.workingDir)) {
      throw new Error(`Target directory does not exist: ${this.workingDir}`);
    }

    process.chdir(this.workingDir);

    try {
      // Execute workflow steps with progress tracking
      this.logger.showProgress(
        0,
        this.config.steps.length,
        "Executing workflow steps",
      );

      for (let i = 0; i < this.config.steps.length; i++) {
        const step = this.config.steps[i];
        if (!step) {
          throw new Error(`Step at index ${i} is undefined`);
        }
        this.logger.startStep(step.name);
        this.logger.debug(
          LogComponent.WORKFLOW,
          `Step ${i + 1}/${this.config.steps.length}: ${step.description || "No description provided"}`,
        );

        // Update progress
        this.logger.showProgress(
          i,
          this.config.steps.length,
          "Executing workflow steps",
          step.name,
        );

        try {
          await this.executeStep(step);
          this.logger.completeStep(step.name);
        } catch (error) {
          this.logger.error(
            LogComponent.WORKFLOW,
            `Step failed: ${step.name}`,
            { error: (error as Error).message, stepIndex: i },
          );
          throw error;
        }
      }

      this.logger.completeProgress(
        `All ${this.config.steps.length} steps completed`,
      );

      this.logger.completeWorkflow(this.config.name);
      await this.logToRunLog(
        `✅ Workflow completed: ${this.config.name} at ${new Date().toISOString()}`,
      );
    } finally {
      // Restore original working directory
      process.chdir(originalCwd);

      // Clean up Universal Path Manager environment variables
      delete process.env.WORKFLOW_OUTPUT_DIR;
      delete process.env.WORKFLOW_NAME;
      delete process.env.WORKFLOW_TIMESTAMP;
      delete process.env.REPORTS_ROOT;
      delete process.env.RUN_LOG_PATH;

      // Clean up custom parameters
      for (const key of Object.keys(this.customParams)) {
        delete process.env[key];
      }
    }
  }

  private async executeStep(step: WorkflowStep): Promise<void> {
    const timeout = this.config.config?.timeout || 300;

    // Enhanced step pre-execution logging
    this.logger.info(LogComponent.WORKFLOW, `🎯 Type: ${step.type}`);
    this.logger.info(LogComponent.WORKFLOW, `⏱️  Timeout: ${timeout}s`);

    if (step.type === "claude") {
      this.logger.info(
        LogComponent.CLAUDE,
        `🧠 Claude step with ${step.tools?.allowed?.length || "all"} tools`,
      );
      if (step.inputs?.length) {
        this.logger.info(
          LogComponent.CLAUDE,
          `📥 Processing ${step.inputs.length} input files`,
        );
      }
      await this.executeClaudeStep(step);
    } else if (step.type === "shell") {
      this.logger.info(
        LogComponent.SHELL,
        `🖥️  Executing ${step.commands?.length || 0} shell commands`,
      );
      await this.executeShellStep(step, timeout);
    } else {
      throw new Error(`Unknown step type: ${step.type}`);
    }

    // Handle outputs
    if (step.outputs) {
      const stepOutputs = new Map<string, string>();
      for (const output of step.outputs) {
        let outputPath: string;

        // For Claude steps, outputs are saved via Universal Path Manager
        if (step.type === "claude") {
          outputPath = this.pathManager.getReportPath(
            this.config.name,
            output.file,
          );
        } else {
          // For shell steps, outputs are in the working directory
          outputPath = `${this.workingDir}/${output.file}`;
        }

        if (existsSync(outputPath)) {
          stepOutputs.set(output.name, outputPath);
          this.logger.debug(
            LogComponent.WORKFLOW,
            `Output saved: ${output.file}`,
          );
        } else {
          this.logger.warn(
            LogComponent.WORKFLOW,
            `Expected output not found: ${output.file}`,
          );
        }
      }
      this.stepOutputs.set(step.name, stepOutputs);
    }
  }

  private async executeClaudeStep(step: WorkflowStep): Promise<void> {
    if (!step.prompt) {
      throw new Error("Claude step requires a prompt");
    }

    const startTime = Date.now();

    // Expand prompt with input file contents if needed
    let expandedPrompt = step.prompt;
    if (step.inputs) {
      this.logger.info(
        LogComponent.CLAUDE,
        `📥 Analyzing ${step.inputs.length} input files for Claude processing:`,
      );

      let totalSize = 0;
      for (const input of step.inputs) {
        const inputStepOutputs = this.stepOutputs.get(input.step);
        if (inputStepOutputs) {
          const inputFile = inputStepOutputs.get(input.output);
          if (inputFile && existsSync(inputFile)) {
            const inputContent = await readFile(inputFile, "utf-8");
            const fileSize = Buffer.byteLength(inputContent, "utf8");
            const lineCount = inputContent.split("\n").length;

            totalSize += fileSize;
            this.logger.info(
              LogComponent.CLAUDE,
              `  📄 ${require("path").basename(inputFile)}: ${Math.round(fileSize / 1024)}KB, ${lineCount} lines`,
            );

            expandedPrompt += `\n\n## Input from ${input.step}:\n${inputContent}`;
          }
        }
      }

      this.logger.info(
        LogComponent.CLAUDE,
        `📊 Total dataset: ${Math.round(totalSize / 1024)}KB across ${step.inputs.length} files`,
      );

      // Size warnings with specific recommendations
      if (totalSize > 200_000) {
        this.logger.warn(
          LogComponent.DATA_PROCESSING,
          `⚠️  Large dataset may cause processing delays`,
        );
      }
      if (totalSize > 500_000) {
        this.logger.warn(
          LogComponent.DATA_PROCESSING,
          `🚨 Very large dataset - may cause processing delays or failures`,
        );
        this.logger.info(
          LogComponent.DATA_PROCESSING,
          `💡 Recommendation: Pre-filter data to focus on high-severity findings only`,
        );
      }
    }

    // Set environment variables for Claude execution
    process.env.INPUT_PROMPT = expandedPrompt;

    // Build Claude args with tool restrictions and permission bypass for automated execution
    let claudeArgs = "--dangerously-skip-permissions";
    if (step.tools?.allowed) {
      claudeArgs += ` --allowedTools '${step.tools.allowed.join(",")}'`;
    }
    if (step.tools?.disallowed) {
      claudeArgs += ` --disallowedTools '${step.tools.disallowed.join(",")}'`;
    }
    process.env.INPUT_CLAUDE_ARGS = claudeArgs;

    // Prepare and run Claude
    const promptConfig = await preparePrompt({
      prompt: expandedPrompt,
      promptFile: "",
    });

    // Enhanced Claude processing monitoring
    this.logger.info(LogComponent.CLAUDE, `🚀 Starting Claude analysis...`);
    this.logger.info(
      LogComponent.CLAUDE,
      `🛠️  Tools: ${step.tools?.allowed?.join(", ") || "all available"}`,
    );

    // Start progress monitoring
    const progressInterval = setInterval(() => {
      const elapsed = Math.round((Date.now() - startTime) / 1000);
      this.logger.info(
        LogComponent.CLAUDE,
        `⏳ Claude processing... ${elapsed}s elapsed`,
      );
    }, 30000); // Every 30 seconds

    try {
      const claudeResponse = await runClaude(promptConfig.path, {
        claudeArgs: claudeArgs,
        allowedTools: step.tools?.allowed?.join(","),
        disallowedTools: step.tools?.disallowed?.join(","),
      });

      clearInterval(progressInterval);

      const duration = Date.now() - startTime;
      const resultSize = Buffer.byteLength(claudeResponse, "utf8");

      this.logger.info(
        LogComponent.CLAUDE,
        `✅ Claude analysis completed in ${Math.round(duration / 1000)}s`,
      );
      this.logger.info(
        LogComponent.CLAUDE,
        `📊 Response size: ${Math.round(resultSize / 1024)}KB`,
      );

      // Save Claude response using Universal Path Manager
      if (step.outputs) {
        for (const output of step.outputs) {
          const outputPath = this.pathManager.getReportPath(
            this.config.name,
            output.file,
          );
          await this.pathManager.ensureDirectoryExists(
            require("path").dirname(outputPath),
          );
          await writeFile(outputPath, claudeResponse, "utf-8");

          // Create "latest" symlink for easy access
          const latestPath = this.pathManager.getLatestLinkPath(
            this.config.name,
            output.file,
          );
          await this.pathManager.createLatestLink(outputPath, latestPath);

          this.logger.info(
            LogComponent.FILE_OPERATIONS,
            `💾 Claude output saved: ${require("path").relative(this.workingDir, outputPath)}`,
          );
        }
      }
    } catch (error) {
      clearInterval(progressInterval);
      const duration = Date.now() - startTime;
      this.logger.error(
        LogComponent.CLAUDE,
        `❌ Claude analysis failed after ${Math.round(duration / 1000)}s: ${(error as Error).message}`,
      );

      // Enhanced error context
      const errorMessage = (error as Error).message || "Unknown error";
      if (errorMessage.includes("content too large")) {
        this.logger.error(
          LogComponent.ERROR_RECOVERY,
          `📊 Data too large for Claude - implement filtering or chunking`,
        );
      }
      if (errorMessage.includes("timeout")) {
        this.logger.error(
          LogComponent.ERROR_RECOVERY,
          `⏰ Claude processing timeout - consider reducing dataset size`,
        );
      }

      throw error;
    }
  }

  private async executeShellStep(
    step: WorkflowStep,
    timeout: number,
  ): Promise<void> {
    if (!step.commands || step.commands.length === 0) {
      throw new Error("Shell step requires commands");
    }

    // Get universal script finder function
    const scriptFinderFunction = this.getScriptFinderFunction();

    for (let cmdIndex = 0; cmdIndex < step.commands.length; cmdIndex++) {
      const command = step.commands[cmdIndex];
      const cmdStartTime = Date.now();

      if (command) {
        this.logger.info(
          LogComponent.SHELL,
          `▶️  Command ${cmdIndex + 1}/${step.commands.length}: ${command.slice(0, 100)}${command.length > 100 ? "..." : ""}`,
        );
      }

      try {
        // Inject script finder function into shell environment
        const enhancedCommand = `${scriptFinderFunction}\n${command}`;

        const { stdout, stderr } = await execAsync(enhancedCommand, {
          timeout: timeout * 1000,
          cwd: this.workingDir,
          env: { ...process.env },
        });

        const cmdDuration = Date.now() - cmdStartTime;
        this.logger.info(
          LogComponent.SHELL,
          `✅ Command ${cmdIndex + 1}/${step.commands.length} completed in ${Math.round(cmdDuration / 1000)}s`,
        );

        // Use logger's shell command method for output
        if (command) {
          this.logger.shellCommand(command, stdout, stderr);
        }
      } catch (error: any) {
        const cmdDuration = Date.now() - cmdStartTime;
        this.logger.error(
          LogComponent.SHELL,
          `❌ Command ${cmdIndex + 1}/${step.commands.length} failed after ${Math.round(cmdDuration / 1000)}s`,
        );
        this.logger.error(LogComponent.SHELL, `💥 Command: ${command}`);
        this.logger.error(LogComponent.SHELL, `💥 Error: ${error.message}`);

        if (error.code === "TIMEOUT") {
          this.logger.error(
            LogComponent.ERROR_RECOVERY,
            `⏰ Command timed out after ${timeout}s - consider increasing timeout`,
          );
          throw new Error(`Command timed out after ${timeout} seconds`);
        }
        // Log command error
        if (command) {
          this.logger.shellCommand(
            command,
            undefined,
            (error as Error).message,
          );
        }
        throw error;
      }
    }
  }

  /**
   * Setup universal path environment variables for reliable workflow execution
   */
  private setupUniversalPaths(): void {
    const pathModule = require("path");
    const workflowRootDir = pathModule.resolve(__dirname, "..");
    const scriptsDir = pathModule.resolve(workflowRootDir, "scripts");

    // Primary paths (NEW STANDARD)
    process.env.WORKFLOW_OUTPUT_DIR = this.outputDir;
    process.env.WORKFLOW_NAME = this.config.name;
    process.env.WORKFLOW_TIMESTAMP = this.generateTimestamp();
    process.env.WORKFLOW_ROOT_DIR = workflowRootDir;
    process.env.WORKFLOW_SCRIPTS_DIR = scriptsDir;
    process.env.WORKFLOW_TARGET_DIR = this.workingDir;

    // Universal Path Manager integration
    process.env.REPORTS_ROOT = this.pathManager.getReportsRoot();
    process.env.RUN_LOG_PATH = this.runLogPath;

    // Script discovery paths
    process.env.CLAUDE_CODE_ACTION_DIR = workflowRootDir; // Legacy compatibility
    const searchPaths = [
      scriptsDir,
      pathModule.resolve(workflowRootDir, "tools"),
      "/usr/local/bin",
      process.env.PATH || "",
    ].filter(Boolean);
    process.env.SCRIPT_SEARCH_PATHS = searchPaths.join(":");

    // Legacy compatibility (DEPRECATED but supported)
    process.env.OUTPUT_DIR = this.outputDir;
    process.env.CLAUDE_OUTPUT_DIR = this.outputDir;

    this.logger.debug(LogComponent.WORKFLOW, "Universal paths configured", {
      outputDir: this.outputDir,
      workflowName: this.config.name,
      scriptsDir,
      workflowRoot: workflowRootDir,
    });
  }

  /**
   * Generate universal script finder function for shell steps
   */
  private getScriptFinderFunction(): string {
    return `
# Universal script finder function
find_script() {
    local script_name="$1"
    local script_path=""

    # Strategy 1: Direct path via WORKFLOW_SCRIPTS_DIR
    if [ -n "$WORKFLOW_SCRIPTS_DIR" ] && [ -f "$WORKFLOW_SCRIPTS_DIR/$script_name" ]; then
        script_path="$WORKFLOW_SCRIPTS_DIR/$script_name"
        echo "✅ Found script via WORKFLOW_SCRIPTS_DIR: $script_path" >&2
        echo "$script_path"
        return 0
    fi

    # Strategy 2: Search in SCRIPT_SEARCH_PATHS
    if [ -n "$SCRIPT_SEARCH_PATHS" ]; then
        IFS=':' read -ra PATHS <<< "$SCRIPT_SEARCH_PATHS"
        for search_path in "\${PATHS[@]}"; do
            if [ -f "$search_path/$script_name" ]; then
                script_path="$search_path/$script_name"
                echo "✅ Found script in search path: $script_path" >&2
                echo "$script_path"
                return 0
            fi
        done
    fi

    # Strategy 3: Relative paths from WORKFLOW_ROOT_DIR
    if [ -n "$WORKFLOW_ROOT_DIR" ]; then
        for rel_path in "scripts" "tools" "bin"; do
            if [ -f "$WORKFLOW_ROOT_DIR/$rel_path/$script_name" ]; then
                script_path="$WORKFLOW_ROOT_DIR/$rel_path/$script_name"
                echo "✅ Found script via relative path: $script_path" >&2
                echo "$script_path"
                return 0
            fi
        done
    fi

    # Strategy 4: System PATH search
    if command -v "$script_name" >/dev/null 2>&1; then
        script_path=$(command -v "$script_name")
        echo "✅ Found script in system PATH: $script_path" >&2
        echo "$script_path"
        return 0
    fi

    echo "❌ Script not found: $script_name" >&2
    echo "🔍 Searched in:" >&2
    echo "  - WORKFLOW_SCRIPTS_DIR: \${WORKFLOW_SCRIPTS_DIR:-unset}" >&2
    echo "  - SCRIPT_SEARCH_PATHS: \${SCRIPT_SEARCH_PATHS:-unset}" >&2
    echo "  - WORKFLOW_ROOT_DIR: \${WORKFLOW_ROOT_DIR:-unset}" >&2
    echo "  - System PATH" >&2
    return 1
}
`;
  }

  /**
   * Generate timestamp for workflow run
   */
  private generateTimestamp(): string {
    return new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19); // YYYY-MM-DDTHH-mm-ss
  }

  /**
   * Log to run log file in output directory
   */
  private async logToRunLog(message: string): Promise<void> {
    try {
      const timestamp = new Date().toISOString();
      const logEntry = `[${timestamp}] ${message}\n`;
      await writeFile(this.runLogPath, logEntry, { flag: "a" });
    } catch (error) {
      this.logger.warn(
        LogComponent.SYSTEM,
        `Failed to write to run log: ${error}`,
      );
    }
  }
}

// Helper function to parse argument value (supports both --arg=value and --arg value formats)
function parseArgValue(
  arg: string,
  args: string[],
  index: number,
  argName: string,
): { value: string; nextIndex: number } {
  if (arg.includes("=")) {
    // Format: --arg=value
    const value = arg.split("=", 2)[1];
    if (!value) {
      throw new Error(`${argName} requires a value`);
    }
    return { value, nextIndex: index };
  } else {
    // Format: --arg value
    const nextArg = args[index + 1];
    if (!nextArg || nextArg.startsWith("-")) {
      throw new Error(`${argName} requires a value`);
    }
    return { value: nextArg, nextIndex: index + 1 };
  }
}

// Parse command line arguments
function parseArgs(): CLIOptions {
  const args = process.argv.slice(2);
  const options: CLIOptions = {};

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (!arg) continue;

    if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (arg === "--list" || arg === "-l") {
      options.list = true;
    } else if ((arg.startsWith("--target") && arg !== "-t") || arg === "-t") {
      const { value, nextIndex } = parseArgValue(arg, args, i, "--target");
      options.target = value;
      i = nextIndex;
    } else if ((arg.startsWith("--output") && arg !== "-o") || arg === "-o") {
      const { value, nextIndex } = parseArgValue(arg, args, i, "--output");
      options.output = value;
      i = nextIndex;
    } else if ((arg.startsWith("--config") && arg !== "-c") || arg === "-c") {
      const { value, nextIndex } = parseArgValue(arg, args, i, "--config");
      options.config = value;
      i = nextIndex;
    } else if ((arg.startsWith("--batch") && arg !== "-b") || arg === "-b") {
      const { value, nextIndex } = parseArgValue(arg, args, i, "--batch");
      options.batch = value;
      i = nextIndex;
    } else if (arg === "--parallel" || arg === "-p") {
      options.parallel = true;
    } else if (arg.startsWith("--timeout") && arg !== "--timeout") {
      const { value, nextIndex } = parseArgValue(arg, args, i, "--timeout");
      options.timeout = parseInt(value);
      i = nextIndex;
    } else if (arg === "--timeout") {
      const { value, nextIndex } = parseArgValue(arg, args, i, "--timeout");
      options.timeout = parseInt(value);
      i = nextIndex;
    } else if (arg.startsWith("--log-level") && arg !== "--log-level") {
      const { value, nextIndex } = parseArgValue(arg, args, i, "--log-level");
      options.logLevel = value;
      i = nextIndex;
    } else if (arg === "--log-level") {
      const { value, nextIndex } = parseArgValue(arg, args, i, "--log-level");
      options.logLevel = value;
      i = nextIndex;
    } else if (arg === "--quiet" || arg === "-q") {
      options.quiet = true;
    } else if (arg === "--verbose" || arg === "-v") {
      options.verbose = true;
    } else if (arg === "--silent") {
      options.silent = true;
    } else if (
      arg.startsWith("--log-components") &&
      arg !== "--log-components"
    ) {
      const { value, nextIndex } = parseArgValue(
        arg,
        args,
        i,
        "--log-components",
      );
      options.logComponents = value;
      i = nextIndex;
    } else if (arg === "--log-components") {
      const { value, nextIndex } = parseArgValue(
        arg,
        args,
        i,
        "--log-components",
      );
      options.logComponents = value;
      i = nextIndex;
    } else if (arg.startsWith("--exclude-logs") && arg !== "--exclude-logs") {
      const { value, nextIndex } = parseArgValue(
        arg,
        args,
        i,
        "--exclude-logs",
      );
      options.excludeLogs = value;
      i = nextIndex;
    } else if (arg === "--exclude-logs") {
      const { value, nextIndex } = parseArgValue(
        arg,
        args,
        i,
        "--exclude-logs",
      );
      options.excludeLogs = value;
      i = nextIndex;
    } else if (arg.startsWith("--output-format") && arg !== "--output-format") {
      const { value, nextIndex } = parseArgValue(
        arg,
        args,
        i,
        "--output-format",
      );
      options.outputFormat = value;
      i = nextIndex;
    } else if (arg === "--output-format") {
      const { value, nextIndex } = parseArgValue(
        arg,
        args,
        i,
        "--output-format",
      );
      options.outputFormat = value;
      i = nextIndex;
    } else if (arg.startsWith("--log-file") && arg !== "--log-file") {
      const { value, nextIndex } = parseArgValue(arg, args, i, "--log-file");
      options.logFile = value;
      i = nextIndex;
    } else if (arg === "--log-file") {
      const { value, nextIndex } = parseArgValue(arg, args, i, "--log-file");
      options.logFile = value;
      i = nextIndex;
    } else if (arg === "--no-file-logs") {
      options.noFileLog = true;
    } else if (arg.startsWith("--show-progress") && arg !== "--show-progress") {
      const { value, nextIndex } = parseArgValue(
        arg,
        args,
        i,
        "--show-progress",
      );
      options.showProgress = value === "true";
      i = nextIndex;
    } else if (arg === "--show-progress") {
      const { value, nextIndex } = parseArgValue(
        arg,
        args,
        i,
        "--show-progress",
      );
      options.showProgress = value === "true";
      i = nextIndex;
    } else if (arg.startsWith("--shell-logs") && arg !== "--shell-logs") {
      const { value, nextIndex } = parseArgValue(arg, args, i, "--shell-logs");
      options.shellLogs = value;
      i = nextIndex;
    } else if (arg === "--shell-logs") {
      const { value, nextIndex } = parseArgValue(arg, args, i, "--shell-logs");
      options.shellLogs = value;
      i = nextIndex;
    } else if (arg.startsWith("--show-commands") && arg !== "--show-commands") {
      const { value, nextIndex } = parseArgValue(
        arg,
        args,
        i,
        "--show-commands",
      );
      options.showCommands = value === "true";
      i = nextIndex;
    } else if (arg === "--show-commands") {
      const { value, nextIndex } = parseArgValue(
        arg,
        args,
        i,
        "--show-commands",
      );
      options.showCommands = value === "true";
      i = nextIndex;
    } else if ((arg.startsWith("--workflow") && arg !== "-w") || arg === "-w") {
      const { value, nextIndex } = parseArgValue(arg, args, i, "--workflow");
      options.workflow = value;
      i = nextIndex;
    } else if (!options.workflow && !arg?.startsWith("-")) {
      // Legacy support: still accept positional argument for backward compatibility
      options.workflow = arg;
    }
  }

  return options;
}

// Convert CLI options to Logger configuration
function parseLoggingOptions(options: CLIOptions): {
  level: LogLevel;
  components: LogComponent[];
  outputFormat: OutputFormat;
  fileLogging: boolean;
  logFile?: string;
  showProgress: boolean;
  terminalOutput: boolean;
  shellLogsMode: "all" | "errors-only" | "none";
  showCommands: boolean;
} {
  // Determine log level
  let level = LogLevel.INFO; // default
  if (options.quiet) {
    level = LogLevel.ERROR;
  } else if (options.verbose) {
    level = LogLevel.DEBUG;
  } else if (options.silent) {
    level = LogLevel.ERROR;
  } else if (options.logLevel) {
    level = parseLogLevel(options.logLevel);
  }

  // Determine enabled components
  let components = Object.values(LogComponent);
  if (options.logComponents) {
    components = parseLogComponents(options.logComponents);
  } else if (options.excludeLogs) {
    const excludeComponents = parseLogComponents(options.excludeLogs);
    components = components.filter((c) => !excludeComponents.includes(c));
  }

  // Determine output format
  let outputFormat = OutputFormat.SUMMARY; // default
  if (options.quiet || options.silent) {
    outputFormat = OutputFormat.MINIMAL;
  } else if (options.verbose) {
    outputFormat = OutputFormat.DETAILED;
  } else if (options.outputFormat) {
    outputFormat = parseOutputFormat(options.outputFormat);
  }

  // File logging configuration
  const fileLogging = !options.noFileLog;
  let logFile: string | undefined;
  if (options.logFile === "auto" || options.logFile === undefined) {
    // Auto-generate timestamped log file - will be handled by logger
    logFile = undefined;
  } else if (options.logFile) {
    logFile = options.logFile;
  }

  // Shell logging mode
  let shellLogsMode: "all" | "errors-only" | "none" = "errors-only";
  if (options.shellLogs === "all") {
    shellLogsMode = "all";
  } else if (options.shellLogs === "none") {
    shellLogsMode = "none";
  }

  return {
    level,
    components,
    outputFormat,
    fileLogging,
    logFile,
    showProgress: options.showProgress ?? true,
    terminalOutput: !options.silent,
    shellLogsMode,
    showCommands: options.showCommands ?? false,
  };
}

// Show help
function showHelp(): void {
  console.log(`
🔧 Enhanced Universal Workflow Runner
====================================

Usage:
  npx tsx src/enhanced-workflow-runner.ts [options]

Basic Options:
  -w, --workflow <file>  Workflow YAML file to execute
  -t, --target <dir>     Target directory to analyze (must exist, default: current)
  -o, --output <dir>     Output directory for reports
  -c, --config <file>    JSON configuration file
  -b, --batch <file>     Batch configuration file
  -p, --parallel         Run workflows in parallel
  --timeout <seconds>    Timeout for each step
  -l, --list             List available workflows
  -h, --help             Show this help

Logging Options:
  --log-level <level>    Set log level: error, warn, info, debug, trace (default: info)
  -q, --quiet            Show errors only (equivalent to --log-level=error)
  -v, --verbose          Show debug information (equivalent to --log-level=debug)
  --silent               No terminal output (logs to file only)

  --log-components <list>    Only show logs from specified components
                             Components: workflow,path-manager,claude,shell-output,batch,validation,system
  --exclude-logs <list>      Hide logs from specified components

  --output-format <format>   Terminal output format: minimal, summary, detailed, json (default: summary)
  --log-file <path>          Log file path (default: auto-generated timestamp)
  --log-file auto            Use auto-generated timestamped log file
  --no-file-logs             Disable file logging

  --shell-logs <mode>        Shell command logging: all, errors-only, none (default: errors-only)
  --show-commands <bool>     Show executed commands: true, false (default: false)
  --show-progress <bool>     Show progress indicators: true, false (default: true)

Examples:
  # Basic usage
  npx tsx src/enhanced-workflow-runner.ts -w workflows/release-readiness-intelligence.yml

  # With custom directories (both formats supported)
  npx tsx src/enhanced-workflow-runner.ts -w workflows/release-readiness-intelligence.yml -t /path/to/project -o ./reports
  npx tsx src/enhanced-workflow-runner.ts -w workflows/release-readiness-intelligence.yml --target=/path/to/project --output=./reports

  # Quiet mode for batch operations (minimal output)
  npx tsx src/enhanced-workflow-runner.ts -b config/batch-config.json --parallel --quiet
  npx tsx src/enhanced-workflow-runner.ts --batch=config/batch-config.json --parallel --quiet

  # Debug mode with detailed logging
  npx tsx src/enhanced-workflow-runner.ts -w workflows/trivy-quick-scan.yml --verbose
  npx tsx src/enhanced-workflow-runner.ts --workflow=workflows/trivy-quick-scan.yml --verbose

  # Custom logging configuration (both formats supported)
  npx tsx src/enhanced-workflow-runner.ts -w workflows/code-quality.yml --log-level=debug --log-components=workflow,claude --output-format=detailed
  npx tsx src/enhanced-workflow-runner.ts --workflow=workflows/code-quality.yml --log-level debug --log-components workflow,claude --output-format detailed

  # Silent mode (file logging only)
  npx tsx src/enhanced-workflow-runner.ts -b config/batch-config.json --silent --log-file=batch-run.log
  npx tsx src/enhanced-workflow-runner.ts --batch=config/batch-config.json --silent --log-file=batch-run.log

  # Show all shell output
  npx tsx src/enhanced-workflow-runner.ts -w workflows/trivy-security-scan.yml --shell-logs=all --show-commands=true
  npx tsx src/enhanced-workflow-runner.ts --workflow=workflows/trivy-security-scan.yml --shell-logs=all --show-commands=true

Note: All options support both space-separated (--option value) and equals-separated (--option=value) formats.

Configuration Files:
  See workflow-config-example.json for configuration format
`);
}

// List available workflows
async function listWorkflows(): Promise<void> {
  console.log("📋 Available Workflows:");
  console.log("======================");

  try {
    const { stdout } = await execAsync('find workflows -name "*.yml" | sort');
    const workflows = stdout.trim().split("\n");

    for (const workflow of workflows) {
      try {
        const content = await readFile(workflow, "utf-8");
        const config = yaml.load(content) as WorkflowConfig;
        console.log(`  ${workflow}`);
        console.log(`    ${config.description || "No description"}`);
        console.log("");
      } catch (error) {
        console.log(`  ${workflow} (invalid format)`);
      }
    }
  } catch (error) {
    console.error("❌ Could not list workflows");
  }
}

// Process batch configuration
async function processBatchConfig(
  batchFile: string,
  parallel: boolean = false,
  logger?: WorkflowLogger,
): Promise<void> {
  const log = logger || new WorkflowLogger();
  const batchContent = await readFile(batchFile, "utf-8");
  const batchConfig: BatchConfig = JSON.parse(batchContent);

  log.info(
    LogComponent.BATCH,
    `Starting batch processing: ${batchConfig.name}`,
  );
  log.info(
    LogComponent.BATCH,
    `Description: ${batchConfig.description || "N/A"}`,
  );
  log.info(
    LogComponent.BATCH,
    `Parallel execution: ${parallel ? "Enabled" : "Disabled"}`,
  );

  if (isCleanBatchConfig(batchConfig)) {
    await processCleanBatchConfig(batchConfig, parallel, log);
  } else if (isLegacyBatchConfig(batchConfig)) {
    log.warn(
      LogComponent.BATCH,
      "Using legacy batch configuration format. Consider migrating to clean format.",
    );
    await processLegacyBatchConfig(batchConfig, parallel, log);
  } else {
    throw new Error("Invalid batch configuration format");
  }
}

// Process clean batch configuration (new format)
async function processCleanBatchConfig(
  batchConfig: CleanBatchConfig,
  parallel: boolean = false,
  logger?: WorkflowLogger,
): Promise<void> {
  const log = logger || new WorkflowLogger();
  log.info(LogComponent.BATCH, `Target: ${batchConfig.target.name}`);
  log.info(LogComponent.BATCH, `Source: ${batchConfig.target.source_dir}`);
  log.info(
    LogComponent.BATCH,
    `Output Base: ${batchConfig.target.output_base}`,
  );
  log.info(
    LogComponent.BATCH,
    `Workflows to run: ${batchConfig.workflows.length}`,
  );
  log.info(
    LogComponent.BATCH,
    `Parallel execution: ${parallel || batchConfig.execution.parallel ? "Enabled" : "Disabled"}`,
  );

  // Show progress for batch processing
  const useParallel = parallel || batchConfig.execution.parallel || false;
  if (!useParallel) {
    log.showProgress(0, batchConfig.workflows.length, "Processing workflows");
  }

  // Validate target directory exists
  if (!existsSync(batchConfig.target.source_dir)) {
    throw new Error(
      `Target source directory not found: ${batchConfig.target.source_dir}`,
    );
  }

  const processWorkflow = async (workflowItem: WorkflowItem, index: number) => {
    const outputDir = require("path").join(
      batchConfig.target.output_base,
      workflowItem.output_subdir,
    );

    log.info(LogComponent.BATCH, `Processing workflow: ${workflowItem.name}`, {
      source: batchConfig.target.source_dir,
      workflow: workflowItem.workflow,
      output: outputDir,
    });

    // Update progress for sequential execution
    if (!useParallel) {
      log.showProgress(
        index,
        batchConfig.workflows.length,
        "Processing workflows",
        workflowItem.name,
      );
    }

    // Validate workflow file exists
    if (!existsSync(workflowItem.workflow)) {
      log.error(
        LogComponent.BATCH,
        `Workflow file not found: ${workflowItem.workflow}`,
      );
      throw new Error(`Workflow file not found: ${workflowItem.workflow}`);
    }

    try {
      if (!workflowItem) {
        throw new Error("Workflow item is undefined");
      }

      const workflowContent = await readFile(workflowItem.workflow, "utf-8");
      const workflow = yaml.load(workflowContent) as WorkflowConfig;

      const runner = new EnhancedWorkflowRunner(
        workflow,
        batchConfig.target.source_dir,
        outputDir,
        workflowItem.custom_params || {},
        log,
      );

      await runner.run();
      log.info(
        LogComponent.BATCH,
        `Workflow ${workflowItem.name} completed successfully`,
      );
    } catch (error) {
      log.error(
        LogComponent.BATCH,
        `Workflow ${workflowItem.name} failed: ${error}`,
      );
      throw error;
    }
  };

  if (useParallel) {
    log.info(LogComponent.BATCH, "Running workflows in parallel...");
    await Promise.all(
      batchConfig.workflows.map((workflow, index) =>
        processWorkflow(workflow, index),
      ),
    );
  } else {
    log.info(LogComponent.BATCH, "Running workflows sequentially...");
    for (let i = 0; i < batchConfig.workflows.length; i++) {
      const workflowItem = batchConfig.workflows[i];
      if (!workflowItem) {
        throw new Error(`Workflow at index ${i} is undefined`);
      }
      await processWorkflow(workflowItem, i);
    }
    log.completeProgress(
      `All ${batchConfig.workflows.length} workflows completed`,
    );
  }

  log.info(LogComponent.BATCH, "Clean batch processing completed!");
}

// Process legacy batch configuration (old format)
async function processLegacyBatchConfig(
  batchConfig: LegacyBatchConfig,
  parallel: boolean = false,
  logger?: WorkflowLogger,
): Promise<void> {
  const log = logger || new WorkflowLogger();
  log.info(
    LogComponent.BATCH,
    `Projects to process: ${batchConfig.projects.length}`,
  );

  if (!parallel) {
    log.showProgress(0, batchConfig.projects.length, "Processing projects");
  }

  const processProject = async (
    project: LegacyProjectConfig,
    index: number,
  ) => {
    const workflowFile = project.workflow || batchConfig.defaults.workflow;

    // SIMPLIFIED: Use explicit output directory from configuration
    log.info(LogComponent.BATCH, `Processing project: ${project.name}`, {
      target: project.target_dir,
      workflow: workflowFile,
      output: project.output_dir,
    });

    if (!parallel) {
      log.showProgress(
        index,
        batchConfig.projects.length,
        "Processing projects",
        project.name,
      );
    }

    // Validate target directory exists
    if (!existsSync(project.target_dir)) {
      log.error(
        LogComponent.BATCH,
        `Target directory does not exist: ${project.target_dir}`,
      );
      throw new Error(`Target directory not found: ${project.target_dir}`);
    }

    // Validate output directory is absolute path
    if (
      !project.output_dir ||
      !require("path").isAbsolute(project.output_dir)
    ) {
      throw new Error(
        `Output directory must be absolute path: ${project.output_dir}`,
      );
    }

    try {
      const workflowContent = await readFile(workflowFile, "utf-8");
      const workflow = yaml.load(workflowContent) as WorkflowConfig;

      if (!project) {
        throw new Error("Project configuration is undefined");
      }

      // FIXED: No outputDir parameter - Universal Path Manager handles this
      const runner = new EnhancedWorkflowRunner(
        workflow,
        project.target_dir,
        project.output_dir, // Use explicit output directory
        project.config?.custom_params || {},
        log,
      );

      await runner.run();
      log.info(
        LogComponent.BATCH,
        `Project ${project.name} completed successfully`,
      );
    } catch (error) {
      log.error(LogComponent.BATCH, `Project ${project.name} failed: ${error}`);
      throw error;
    }
  };

  if (parallel) {
    log.info(LogComponent.BATCH, "Running projects in parallel...");
    await Promise.all(
      batchConfig.projects.map((project, index) => {
        if (!project) {
          throw new Error(`Project at index ${index} is undefined`);
        }
        return processProject(project, index);
      }),
    );
  } else {
    log.info(LogComponent.BATCH, "Running projects sequentially...");
    for (let i = 0; i < batchConfig.projects.length; i++) {
      const project = batchConfig.projects[i];
      if (!project) {
        throw new Error(`Project at index ${i} is undefined`);
      }
      await processProject(project, i);
    }
    log.completeProgress(
      `All ${batchConfig.projects.length} projects completed`,
    );
  }

  log.info(LogComponent.BATCH, "Legacy batch processing completed!");
}

// Main function
async function main(): Promise<void> {
  const options = parseArgs();

  if (options.help) {
    showHelp();
    return;
  }

  if (options.list) {
    await listWorkflows();
    return;
  }

  // Initialize logger based on CLI options
  const loggingConfig = parseLoggingOptions(options);
  const logger = initializeLogger(loggingConfig);

  if (options.batch) {
    await processBatchConfig(options.batch, options.parallel, logger);
    return;
  }

  if (!options.workflow) {
    logger.error(
      LogComponent.SYSTEM,
      "No workflow specified. Use --help for usage information.",
    );
    process.exit(1);
  }

  const workflowFile = options.workflow;
  const workingDir = options.target || process.cwd();

  if (!existsSync(workflowFile)) {
    logger.error(
      LogComponent.SYSTEM,
      `Workflow file not found: ${workflowFile}`,
    );
    process.exit(1);
  }

  try {
    logger.info(LogComponent.SYSTEM, `Loading workflow: ${workflowFile}`);
    const workflowContent = await readFile(workflowFile, "utf-8");
    const workflow = yaml.load(workflowContent) as WorkflowConfig;

    logger.info(LogComponent.SYSTEM, `Workflow loaded: ${workflow.name}`);

    const runner = new EnhancedWorkflowRunner(
      workflow,
      workingDir,
      options.output,
      {},
      logger,
    );
    await runner.run();

    logger.info(
      LogComponent.SYSTEM,
      "Workflow execution completed successfully!",
    );
  } catch (error) {
    logger.error(LogComponent.SYSTEM, `Workflow execution failed: ${error}`);
    process.exit(1);
  }
}

// Run main if this file is executed directly
if (require.main === module) {
  main();
}

export { EnhancedWorkflowRunner };
