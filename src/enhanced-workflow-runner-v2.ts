#!/usr/bin/env tsx

/**
 * Enhanced Workflow Runner v2 with YAML-driven File Management
 * Integrates the new file management system with existing workflow execution
 */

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

// Import the new file management system
import { YAMLFileManager } from "./file-management/YAMLFileManager";
import {
  FileManagementConfig,
  EnhancedWorkflow,
  WorkflowStep as EnhancedWorkflowStep,
  ExecutionContext,
  FileOutput,
  FileInput,
  ValidationResult,
  WorkflowManifest
} from "./file-management/types";

const execAsync = promisify(exec);

// Extended interfaces that support both legacy and new file management
interface WorkflowStep extends EnhancedWorkflowStep {
  // Legacy support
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

interface WorkflowConfig extends EnhancedWorkflow {
  // Legacy compatibility
  steps: WorkflowStep[];
}

// Legacy interfaces for backward compatibility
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
    continue_on_error?: boolean;
    retry_attempts?: number;
    timeout?: number;
  };
  workflows: WorkflowItem[];
}

class EnhancedWorkflowRunnerV2 {
  private config: WorkflowConfig;
  private workingDir: string;
  private outputDir: string;
  private explicitOutputDir?: string;
  private customParams: Record<string, string>;
  private logger: WorkflowLogger;
  private pathManager: UniversalPathManager;
  private fileManager?: YAMLFileManager;
  private runLogPath: string;
  private stepOutputs: Map<string, Map<string, string>> = new Map();
  private executionContext: ExecutionContext;
  private workflowManifest?: WorkflowManifest;

  constructor(
    config: WorkflowConfig,
    workingDir: string,
    customParams: Record<string, string> = {},
    explicitOutputDir?: string,
    logger?: WorkflowLogger,
  ) {
    this.logger = logger || new WorkflowLogger();

    // Validate workflow configuration
    const validator = new WorkflowConfigValidator();
    const { isValid, errors, warnings } = validator.validateWorkflow(config, workingDir);

    if (!isValid) {
      const errorMessage = errors.map(e => e.message).join(", ");
      throw new ValidationError(`Workflow validation failed: ${errorMessage}`);
    }

    // Log validation warnings
    warnings.forEach((warning) => {
      this.logger.warn(
        LogComponent.VALIDATION,
        `${warning.code}: ${warning.message}`,
        {
          suggestion: warning.suggestion,
        },
      );
    });

    this.config = config;
    this.workingDir = workingDir;
    this.customParams = customParams;
    this.explicitOutputDir = explicitOutputDir;

    // Initialize Universal Path Manager
    this.pathManager = new UniversalPathManager(workingDir);
    this.outputDir = this.pathManager.getWorkflowOutputDir(
      config.name,
      this.explicitOutputDir,
    );

    // Initialize run log path
    this.runLogPath = this.pathManager.getConsolidatedRunLogPath(
      this.outputDir,
    );

    // Initialize file management if configuration exists
    if (config.fileManagement) {
      this.initializeFileManagement();
    }

    // Initialize execution context
    this.executionContext = this.createExecutionContext();
  }

  private initializeFileManagement(): void {
    if (!this.config.fileManagement) return;

    // Create file manager with enhanced configuration
    const fileConfig: FileManagementConfig = {
      ...this.config.fileManagement,
      basePath: this.config.fileManagement.basePath?.replace(
        '${OUTPUT_DIR}',
        this.outputDir
      ) || this.outputDir
    };

    this.fileManager = new YAMLFileManager(fileConfig);

    this.logger.info(
      LogComponent.WORKFLOW,
      `🗂️  File Management: ${fileConfig.strategy} strategy enabled`,
    );

    if (fileConfig.categories) {
      const categoryCount = Object.keys(fileConfig.categories).length;
      this.logger.debug(
        LogComponent.WORKFLOW,
        `📁 Categories: ${categoryCount} configured`,
      );
    }
  }

  private createExecutionContext(): ExecutionContext {
    const now = new Date();
    const timestamp = now.toISOString().replace(/[:.]/g, '-').replace(/T/, '_').split('.')[0];

    return {
      workflowName: this.config.name,
      executionId: this.generateExecutionId(),
      timestamp,
      date: now.toISOString().split('T')[0],
      time: now.toTimeString().split(' ')[0].replace(/:/g, '-'),
      env: this.detectEnvironment(),
      interactive: process.stdout.isTTY || false,
      batch: !!process.env.BATCH_MODE,
      outputDir: this.outputDir,
      variables: { ...this.customParams }
    };
  }

  private generateExecutionId(): string {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substr(2, 9);
    return `${timestamp}-${random}`;
  }

  private detectEnvironment(): 'development' | 'staging' | 'production' | 'ci' {
    if (process.env.CI) return 'ci';
    if (process.env.NODE_ENV === 'production') return 'production';
    if (process.env.NODE_ENV === 'staging') return 'staging';
    return 'development';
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

    if (this.fileManager) {
      this.logger.info(
        LogComponent.WORKFLOW,
        `🗂️  File management enabled with ${this.config.fileManagement?.strategy} strategy`,
      );
    }

    // Validate and change to working directory for execution
    const originalCwd = process.cwd();

    // Ensure output directory exists using Path Manager
    await this.pathManager.ensureDirectoryExists(this.outputDir);

    // Initialize workflow manifest if file management is enabled
    if (this.fileManager) {
      this.workflowManifest = await this.fileManager.generateManifest(this.executionContext);
    }

    // Set Universal Path Manager environment variables
    this.setupUniversalPaths();

    // Log run start to output directory
    await this.logToRunLog(
      `🚀 Starting workflow: ${this.config.name} at ${new Date().toISOString()}`,
    );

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

      this.logger.showProgress(
        this.config.steps.length,
        this.config.steps.length,
        "Workflow completed successfully",
      );

      // Finalize workflow execution
      await this.finalizeWorkflow();

    } finally {
      // Restore original working directory
      process.chdir(originalCwd);

      // Clean up custom environment variables
      for (const key of Object.keys(this.customParams)) {
        delete process.env[key];
      }
    }
  }

  private async executeStep(step: WorkflowStep): Promise<void> {
    const timeout = this.config.config?.timeout || 300;

    // Update execution context for this step
    this.executionContext.stepName = step.name;

    // Enhanced step pre-execution logging
    this.logger.info(LogComponent.WORKFLOW, `🎯 Type: ${step.type}`);
    this.logger.info(LogComponent.WORKFLOW, `⏱️  Timeout: ${timeout}s`);

    // File management pre-execution hooks
    if (this.fileManager && step.fileInputs) {
      await this.validateStepInputs(step);
    }

    if (this.fileManager && (step.fileOutputs || step.fileInputs)) {
      await this.setupStepFileEnvironment(step);
    }

    // Execute step based on type
    if (step.type === "claude") {
      this.logger.info(
        LogComponent.CLAUDE,
        `🧠 Claude step with ${step.tools?.allowed?.length || "all"} tools`,
      );
      if (step.inputs?.length || step.fileInputs?.length) {
        const inputCount = (step.inputs?.length || 0) + (step.fileInputs?.length || 0);
        this.logger.info(
          LogComponent.CLAUDE,
          `📥 Processing ${inputCount} input files`,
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

    // File management post-execution hooks
    if (this.fileManager && step.fileOutputs) {
      await this.processStepOutputs(step);
    }

    // Handle legacy outputs for backward compatibility
    await this.handleLegacyOutputs(step);
  }

  private async validateStepInputs(step: WorkflowStep): Promise<void> {
    if (!this.fileManager || !step.fileInputs) return;

    this.logger.debug(
      LogComponent.WORKFLOW,
      `🔍 Validating ${step.fileInputs.length} file inputs`,
    );

    const validation = await this.fileManager.validateStepInputs(step, this.executionContext);

    if (!validation.valid) {
      const errorMessages = validation.errors.map(e => e.message).join(', ');
      throw new Error(`Step input validation failed: ${errorMessages}`);
    }

    if (validation.warnings.length > 0) {
      validation.warnings.forEach(warning => {
        this.logger.warn(
          LogComponent.WORKFLOW,
          `Input validation warning: ${warning.message}`,
        );
      });
    }
  }

  private async setupStepFileEnvironment(step: WorkflowStep): Promise<void> {
    if (!this.fileManager) return;

    this.logger.debug(
      LogComponent.WORKFLOW,
      `🔧 Setting up file environment for step: ${step.name}`,
    );

    // Generate file-related environment variables
    const fileVars = this.fileManager.generateFileVars(step, this.executionContext);

    // Set environment variables
    for (const [key, value] of Object.entries(fileVars)) {
      process.env[key] = value;
      this.logger.debug(
        LogComponent.WORKFLOW,
        `📝 ${key}=${value}`,
      );
    }

    // Ensure output directories exist
    if (step.fileOutputs) {
      for (const output of step.fileOutputs) {
        const outputPath = this.fileManager.resolvePath(output, this.executionContext);
        await this.fileManager.ensurePath(outputPath);
      }
    }
  }

  private async processStepOutputs(step: WorkflowStep): Promise<void> {
    if (!this.fileManager || !step.fileOutputs) return;

    this.logger.debug(
      LogComponent.WORKFLOW,
      `📤 Processing ${step.fileOutputs.length} file outputs`,
    );

    const result = await this.fileManager.processStepOutputs(step, this.executionContext);

    // Log results
    this.logger.info(
      LogComponent.WORKFLOW,
      `✅ Files processed: ${result.summary.succeeded}/${result.summary.total} successful`,
    );

    if (result.summary.failed > 0) {
      this.logger.warn(
        LogComponent.WORKFLOW,
        `⚠️  Failed files: ${result.summary.failed}`,
      );
    }

    if (result.summary.warnings > 0) {
      this.logger.warn(
        LogComponent.WORKFLOW,
        `⚠️  Warnings: ${result.summary.warnings}`,
      );
    }

    // Store outputs for step dependencies
    const stepOutputs = new Map<string, string>();
    for (const fileResult of result.results) {
      if (fileResult.success && fileResult.metadata) {
        stepOutputs.set(fileResult.metadata.name, fileResult.filePath);
      }
    }
    this.stepOutputs.set(step.name, stepOutputs);
  }

  private async handleLegacyOutputs(step: WorkflowStep): Promise<void> {
    // Handle legacy outputs for backward compatibility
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
            `📄 Legacy output saved: ${output.file}`,
          );
        } else {
          this.logger.warn(
            LogComponent.WORKFLOW,
            `⚠️  Expected legacy output not found: ${output.file}`,
          );
        }
      }

      // Merge with existing step outputs
      const existingOutputs = this.stepOutputs.get(step.name) || new Map();
      for (const [key, value] of stepOutputs) {
        existingOutputs.set(key, value);
      }
      this.stepOutputs.set(step.name, existingOutputs);
    }
  }

  private async executeClaudeStep(step: WorkflowStep): Promise<void> {
    if (!step.prompt) {
      throw new Error("Claude step requires a prompt");
    }

    const startTime = Date.now();

    // Expand prompt with input file contents
    let expandedPrompt = step.prompt;
    let totalSize = 0;

    // Handle legacy inputs
    if (step.inputs) {
      this.logger.info(
        LogComponent.CLAUDE,
        `📥 Processing ${step.inputs.length} legacy input files:`,
      );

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
    }

    // Handle new file inputs
    if (step.fileInputs && this.fileManager) {
      this.logger.info(
        LogComponent.CLAUDE,
        `📥 Processing ${step.fileInputs.length} file inputs:`,
      );

      for (const input of step.fileInputs) {
        const inputPath = this.fileManager.resolveInputPath(input, this.executionContext);
        if (existsSync(inputPath)) {
          const inputContent = await readFile(inputPath, "utf-8");
          const fileSize = Buffer.byteLength(inputContent, "utf8");
          const lineCount = inputContent.split("\n").length;

          totalSize += fileSize;
          this.logger.info(
            LogComponent.CLAUDE,
            `  📄 ${require("path").basename(inputPath)}: ${Math.round(fileSize / 1024)}KB, ${lineCount} lines`,
          );

          expandedPrompt += `\n\n## Input file ${input.file} from step ${input.step}:\nFile path: ${inputPath}\n\n${inputContent}`;
        } else {
          this.logger.warn(
            LogComponent.CLAUDE,
            `⚠️  Input file not found: ${inputPath}`,
          );
        }
      }
    }

    if (totalSize > 0) {
      this.logger.info(
        LogComponent.CLAUDE,
        `📊 Total dataset: ${Math.round(totalSize / 1024)}KB`,
      );

      // Size warnings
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
      }
    }

    // Set environment variables for Claude execution
    process.env.INPUT_PROMPT = expandedPrompt;

    // Build Claude args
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

    this.logger.info(LogComponent.CLAUDE, `🚀 Starting Claude analysis...`);
    this.logger.info(
      LogComponent.CLAUDE,
      `🛠️  Tools: ${step.tools?.allowed?.join(", ") || "all available"}`,
    );

    await runClaude(promptConfig);

    const duration = (Date.now() - startTime) / 1000;
    this.logger.info(
      LogComponent.CLAUDE,
      `✅ Claude analysis completed in ${duration.toFixed(1)}s`,
    );
  }

  private async executeShellStep(step: WorkflowStep, timeout: number): Promise<void> {
    if (!step.commands || step.commands.length === 0) {
      this.logger.warn(LogComponent.SHELL, "No commands to execute");
      return;
    }

    for (let i = 0; i < step.commands.length; i++) {
      const command = step.commands[i];
      this.logger.debug(
        LogComponent.SHELL,
        `📝 Command ${i + 1}/${step.commands.length}: ${command.substring(0, 100)}${command.length > 100 ? "..." : ""}`,
      );

      const startTime = Date.now();

      try {
        const { stdout, stderr } = await execAsync(command, {
          timeout: timeout * 1000,
          maxBuffer: 10 * 1024 * 1024, // 10MB buffer
          env: { ...process.env }, // Include all environment variables
        });

        const duration = (Date.now() - startTime) / 1000;

        if (stdout) {
          this.logger.debug(LogComponent.SHELL, `📤 Output: ${stdout.trim()}`);
        }
        if (stderr) {
          this.logger.warn(LogComponent.SHELL, `⚠️  Error output: ${stderr.trim()}`);
        }

        this.logger.debug(
          LogComponent.SHELL,
          `✅ Command completed in ${duration.toFixed(1)}s`,
        );

        // Log to run log
        await this.logToRunLog(
          `Command ${i + 1}/${step.commands.length} completed in ${duration.toFixed(1)}s`,
        );

      } catch (error: any) {
        const duration = (Date.now() - startTime) / 1000;
        this.logger.error(
          LogComponent.SHELL,
          `❌ Command failed after ${duration.toFixed(1)}s: ${error.message}`,
        );

        if (error.stdout) {
          this.logger.debug(LogComponent.SHELL, `📤 Output: ${error.stdout}`);
        }
        if (error.stderr) {
          this.logger.debug(LogComponent.SHELL, `📤 Error: ${error.stderr}`);
        }

        throw new Error(`Shell command failed: ${error.message}`);
      }
    }
  }

  private async finalizeWorkflow(): Promise<void> {
    // Log completion
    await this.logToRunLog(
      `✅ Workflow completed: ${this.config.name} at ${new Date().toISOString()}`,
    );

    // File management cleanup and finalization
    if (this.fileManager) {
      try {
        // Create symlinks if configured
        await this.fileManager.createSymlinks(this.executionContext);

        // Run cleanup if configured
        await this.fileManager.cleanupFiles(this.executionContext);

        this.logger.info(
          LogComponent.WORKFLOW,
          `🧹 File management cleanup completed`,
        );
      } catch (error) {
        this.logger.warn(
          LogComponent.WORKFLOW,
          `⚠️  File management cleanup warning: ${error.message}`,
        );
      }
    }

    this.logger.completeWorkflow(this.config.name);
  }

  private setupUniversalPaths(): void {
    // Set workflow output directory environment variable
    process.env.WORKFLOW_OUTPUT_DIR = this.outputDir;

    // Backward compatibility
    if (!process.env.OUTPUT_DIR) {
      process.env.OUTPUT_DIR = this.outputDir;
    }
  }

  private async logToRunLog(message: string): Promise<void> {
    try {
      const timestamp = new Date().toISOString();
      const logEntry = `[${timestamp}] ${message}\n`;
      await writeFile(this.runLogPath, logEntry, { flag: "a" });
    } catch (error) {
      this.logger.warn(
        LogComponent.SYSTEM,
        `Failed to write to run log: ${error.message}`,
      );
    }
  }
}

// Export for use in other modules
export {
  EnhancedWorkflowRunnerV2,
  WorkflowConfig,
  WorkflowStep,
  ExecutionContext,
  FileOutput,
  FileInput
};