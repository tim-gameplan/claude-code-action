#!/usr/bin/env tsx

/**
 * CLI v2 for Enhanced Workflow Runner with YAML File Management
 * Demonstrates the new file management capabilities
 */

import { readFile } from "fs/promises";
import { existsSync } from "fs";
import * as yaml from "js-yaml";
import { program } from "commander";
import { EnhancedWorkflowRunnerV2 } from "./enhanced-workflow-runner-v2";
import type { EnhancedWorkflow } from "./file-management/types";
import {
  LogLevel,
  LogComponent,
  OutputFormat,
  parseLogLevel,
  parseLogComponents,
  parseOutputFormat,
  initializeLogger,
} from "./utils/logger.js";

interface CLIOptions {
  workingDir?: string;
  outputDir?: string;
  logLevel?: string;
  logComponents?: string;
  outputFormat?: string;
  quiet?: boolean;
  verbose?: boolean;
  silent?: boolean;
  parallel?: boolean;
  customParams?: string[];
  fileManagement?: boolean;
  validateOnly?: boolean;
  dryRun?: boolean;
}

async function loadWorkflowConfig(filePath: string): Promise<EnhancedWorkflow> {
  if (!existsSync(filePath)) {
    throw new Error(`Workflow file not found: ${filePath}`);
  }

  const content = await readFile(filePath, "utf-8");

  try {
    const config = yaml.load(content) as EnhancedWorkflow;

    if (!config.name) {
      throw new Error("Workflow must have a name");
    }

    if (!config.steps || config.steps.length === 0) {
      throw new Error("Workflow must have at least one step");
    }

    return config;
  } catch (error) {
    throw new Error(
      `Failed to parse workflow YAML: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function parseCustomParams(params: string[]): Record<string, string> {
  const result: Record<string, string> = {};

  for (const param of params) {
    const [key, ...valueParts] = param.split("=");
    if (!key || valueParts.length === 0) {
      throw new Error(`Invalid parameter format: ${param}. Use KEY=VALUE`);
    }
    result[key] = valueParts.join("=");
  }

  return result;
}

async function runWorkflow(
  workflowFile: string,
  options: CLIOptions,
): Promise<void> {
  console.log(`🚀 Enhanced Workflow Runner v2 - YAML File Management`);
  console.log(`📄 Loading workflow: ${workflowFile}`);

  // Load and validate workflow configuration
  const config = await loadWorkflowConfig(workflowFile);

  // Setup logging
  const logLevel = options.quiet
    ? LogLevel.ERROR
    : options.verbose
      ? LogLevel.DEBUG
      : options.silent
        ? LogLevel.ERROR
        : parseLogLevel(options.logLevel) || LogLevel.INFO;

  const logComponents = parseLogComponents(options.logComponents);
  const outputFormat =
    parseOutputFormat(options.outputFormat) || OutputFormat.SUMMARY;

  const logger = initializeLogger({
    level: logLevel,
    components: logComponents,
    outputFormat,
    showProgress: !options.silent,
  });

  // Show workflow information
  logger.info(LogComponent.WORKFLOW, `📋 Workflow: ${config.name}`);
  if (config.description) {
    logger.info(LogComponent.WORKFLOW, `📝 Description: ${config.description}`);
  }
  if (config.version) {
    logger.info(LogComponent.WORKFLOW, `🔖 Version: ${config.version}`);
  }

  // Show file management status
  if (config.fileManagement) {
    logger.info(
      LogComponent.WORKFLOW,
      `🗂️  File Management: ${config.fileManagement.strategy} strategy`,
    );

    if (config.fileManagement.categories) {
      const categoryNames = Object.keys(config.fileManagement.categories);
      logger.info(
        LogComponent.WORKFLOW,
        `📁 Categories: ${categoryNames.join(", ")}`,
      );
    }
  } else {
    logger.warn(
      LogComponent.WORKFLOW,
      `⚠️  No file management configuration - using legacy mode`,
    );
  }

  logger.info(LogComponent.WORKFLOW, `📊 Steps: ${config.steps.length}`);

  // Parse custom parameters
  const customParams = options.customParams
    ? parseCustomParams(options.customParams)
    : {};

  if (Object.keys(customParams).length > 0) {
    logger.info(
      LogComponent.WORKFLOW,
      `🔧 Custom parameters: ${Object.keys(customParams).join(", ")}`,
    );
  }

  // Validate only mode
  if (options.validateOnly) {
    logger.info(LogComponent.WORKFLOW, `✅ Workflow validation completed`);
    return;
  }

  // Dry run mode
  if (options.dryRun) {
    logger.info(LogComponent.WORKFLOW, `🧪 Dry run mode - no actual execution`);

    // Show what would be executed
    for (let i = 0; i < config.steps.length; i++) {
      const step = config.steps[i]!;
      logger.info(
        LogComponent.WORKFLOW,
        `${i + 1}. ${step.name} (${step.type})`,
      );

      if (step.fileOutputs) {
        logger.info(
          LogComponent.WORKFLOW,
          `   📤 Outputs: ${step.fileOutputs.map((o) => o.name).join(", ")}`,
        );
      }

      if (step.fileInputs) {
        logger.info(
          LogComponent.WORKFLOW,
          `   📥 Inputs: ${step.fileInputs.map((i) => i.file).join(", ")}`,
        );
      }
    }

    logger.info(LogComponent.WORKFLOW, `✅ Dry run completed`);
    return;
  }

  // Determine working directory
  const workingDir = options.workingDir || process.cwd();
  if (!existsSync(workingDir)) {
    throw new Error(`Working directory does not exist: ${workingDir}`);
  }

  logger.info(LogComponent.WORKFLOW, `📂 Working directory: ${workingDir}`);

  if (options.outputDir) {
    logger.info(
      LogComponent.WORKFLOW,
      `📁 Output directory: ${options.outputDir}`,
    );
  }

  // Create and run workflow
  const runner = new EnhancedWorkflowRunnerV2(
    config,
    workingDir,
    customParams,
    options.outputDir,
    logger,
  );

  const startTime = Date.now();

  try {
    await runner.run();

    const duration = (Date.now() - startTime) / 1000;
    logger.info(
      LogComponent.WORKFLOW,
      `🎉 Workflow completed successfully in ${duration.toFixed(1)}s`,
    );
  } catch (error) {
    const duration = (Date.now() - startTime) / 1000;
    logger.error(
      LogComponent.WORKFLOW,
      `❌ Workflow failed after ${duration.toFixed(1)}s: ${error instanceof Error ? error.message : String(error)}`,
    );

    process.exit(1);
  }
}

// CLI setup
program
  .name("workflow-runner-v2")
  .description("Enhanced Workflow Runner v2 with YAML File Management")
  .version("2.0.0");

program
  .command("run <workflow>")
  .description("Run a workflow with YAML file management")
  .option("-d, --working-dir <dir>", "Working directory for execution")
  .option("-o, --output-dir <dir>", "Output directory for results")
  .option(
    "--log-level <level>",
    "Logging level (error, warn, info, debug, trace)",
  )
  .option(
    "--log-components <components>",
    "Comma-separated list of log components",
  )
  .option(
    "--output-format <format>",
    "Output format (minimal, summary, detailed, json)",
  )
  .option("-q, --quiet", "Quiet mode (errors only)")
  .option("-v, --verbose", "Verbose mode (debug level)")
  .option("--silent", "Silent mode (no terminal output)")
  .option("-p, --parallel", "Enable parallel execution where possible")
  .option(
    "--param <key=value>",
    "Custom parameters",
    (value: string, previous: string[]) => {
      return previous ? [...previous, value] : [value];
    },
  )
  .option("--validate-only", "Only validate workflow without execution")
  .option("--dry-run", "Show what would be executed without running")
  .action(async (workflow: string, options: CLIOptions) => {
    try {
      // Set custom parameters as array if provided
      options.customParams = (options as any).param || [];
      await runWorkflow(workflow, options);
    } catch (error) {
      console.error(
        `❌ Error: ${error instanceof Error ? error.message : String(error)}`,
      );
      process.exit(1);
    }
  });

program
  .command("validate <workflow>")
  .description("Validate a workflow configuration")
  .action(async (workflow: string) => {
    try {
      const config = await loadWorkflowConfig(workflow);
      console.log(`✅ Workflow validation passed: ${config.name}`);

      // Show workflow summary
      console.log(`📋 Steps: ${config.steps.length}`);

      if (config.fileManagement) {
        console.log(`🗂️  File Management: ${config.fileManagement.strategy}`);

        if (config.fileManagement.categories) {
          const categories = Object.keys(config.fileManagement.categories);
          console.log(`📁 Categories: ${categories.join(", ")}`);
        }
      }
    } catch (error) {
      console.error(
        `❌ Validation failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      process.exit(1);
    }
  });

program
  .command("info <workflow>")
  .description("Show detailed information about a workflow")
  .action(async (workflow: string) => {
    try {
      const config = await loadWorkflowConfig(workflow);

      console.log(`📄 Workflow Information`);
      console.log(`${"=".repeat(50)}`);
      console.log(`Name: ${config.name}`);
      console.log(`Description: ${config.description || "N/A"}`);
      console.log(`Version: ${config.version || "N/A"}`);
      console.log(`Steps: ${config.steps.length}`);

      if (config.fileManagement) {
        console.log(`\n🗂️  File Management Configuration:`);
        console.log(`Strategy: ${config.fileManagement.strategy}`);
        console.log(`Base Path: ${config.fileManagement.basePath}`);

        if (config.fileManagement.categories) {
          console.log(`\n📁 Categories:`);
          for (const [name, category] of Object.entries(
            config.fileManagement.categories,
          )) {
            console.log(`  ${name}:`);
            console.log(`    Path: ${category.path}`);
            console.log(`    Retention: ${category.retention}`);
            console.log(`    Formats: ${category.formats.join(", ")}`);
          }
        }
      }

      console.log(`\n📊 Steps:`);
      for (let i = 0; i < config.steps.length; i++) {
        const step = config.steps[i]!;
        console.log(`  ${i + 1}. ${step.name} (${step.type})`);

        if (step.description) {
          console.log(`     Description: ${step.description}`);
        }

        if (step.fileOutputs && step.fileOutputs.length > 0) {
          console.log(
            `     Outputs: ${step.fileOutputs.map((o) => o.name).join(", ")}`,
          );
        }

        if (step.fileInputs && step.fileInputs.length > 0) {
          console.log(
            `     Inputs: ${step.fileInputs.map((i) => i.file).join(", ")}`,
          );
        }
      }
    } catch (error) {
      console.error(
        `❌ Error: ${error instanceof Error ? error.message : String(error)}`,
      );
      process.exit(1);
    }
  });

// Parse command line arguments
program.parse();

// Show help if no command provided
if (!process.argv.slice(2).length) {
  program.outputHelp();
}
