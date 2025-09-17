#!/usr/bin/env tsx

import { readFile, writeFile, mkdir, symlink, unlink } from "fs/promises";
import { existsSync } from "fs";
import { exec } from "child_process";
import { promisify } from "util";
import * as yaml from "js-yaml";
import { runClaude } from "./standalone-run-claude.js";
import { preparePrompt } from "./prepare-prompt.js";
import { setupClaudeCodeSettings } from "./standalone-setup-claude-code-settings.js";
import { validateEnvironmentVariables } from "./validate-env.js";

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

interface ProjectConfig {
  name: string;
  path: string;
  output_dir: string;
  workflow?: string;
  config?: {
    timeout?: number;
    custom_params?: Record<string, string>;
  };
}

interface BatchConfig {
  name: string;
  description?: string;
  defaults: {
    output_base: string;
    workflow: string;
    parallel?: boolean;
    timestamp_format?: string;
  };
  projects: ProjectConfig[];
  templates?: Record<string, any>;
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
}

class EnhancedWorkflowRunner {
  private config: WorkflowConfig;
  private workingDir: string;
  private outputDir: string;
  private stepOutputs: Map<string, Map<string, string>> = new Map();
  private customParams: Record<string, string>;

  constructor(
    config: WorkflowConfig,
    workingDir: string = process.cwd(),
    outputDir?: string,
    customParams: Record<string, string> = {}
  ) {
    this.config = config;
    this.workingDir = workingDir;
    this.customParams = customParams;

    // Set up output directory
    if (outputDir) {
      this.outputDir = outputDir;
    } else {
      const baseOutputDir = process.env.CLAUDE_OUTPUT_DIR || `${process.env.HOME}/security-analysis`;
      const projectName = process.env.PROJECT_NAME || require('path').basename(this.workingDir);
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      this.outputDir = `${baseOutputDir}/${projectName}_${timestamp}`;
    }
  }

  async run(): Promise<void> {
    console.log(`🚀 Starting workflow: ${this.config.name}`);
    console.log(`📋 Description: ${this.config.description || 'N/A'}`);
    console.log(`📁 Working directory: ${this.workingDir}`);
    console.log(`📂 Output directory: ${this.outputDir}`);
    console.log("");

    // Validate and change to working directory for execution
    const originalCwd = process.cwd();

    // Ensure output directory exists
    await mkdir(this.outputDir, { recursive: true });

    // Set environment variables - convert to absolute path
    const absoluteOutputDir = require('path').resolve(originalCwd, this.outputDir);
    process.env.OUTPUT_DIR = absoluteOutputDir;

    // Set custom parameters as environment variables
    for (const [key, value] of Object.entries(this.customParams)) {
      process.env[key] = value;
    }

    // Validate environment variables
    try {
      await validateEnvironmentVariables();
    } catch (error) {
      console.warn(`⚠️  Environment validation warning: ${error}`);
    }

    // Set up Claude Code settings
    await setupClaudeCodeSettings();

    // Check if working directory exists
    if (!existsSync(this.workingDir)) {
      throw new Error(`Target directory does not exist: ${this.workingDir}`);
    }

    process.chdir(this.workingDir);

    try {
      // Execute workflow steps
      for (let i = 0; i < this.config.steps.length; i++) {
        const step = this.config.steps[i];
        console.log(`📋 Step ${i + 1}/${this.config.steps.length}: ${step.name}`);
        console.log(`   ${step.description || 'No description provided'}`);
        console.log("   " + "-".repeat(50));

        try {
          await this.executeStep(step);
          console.log(`   ✅ Step completed successfully`);
        } catch (error) {
          console.error(`   ❌ Step failed: ${error}`);
          throw error;
        }
        console.log("");
      }

      console.log(`✅ Workflow completed: ${this.config.name}`);
    } finally {
      // Restore original working directory
      process.chdir(originalCwd);
    }
  }

  private async executeStep(step: WorkflowStep): Promise<void> {
    const timeout = this.config.config?.timeout || 300;

    if (step.type === "claude") {
      await this.executeClaudeStep(step, timeout);
    } else if (step.type === "shell") {
      await this.executeShellStep(step, timeout);
    } else {
      throw new Error(`Unknown step type: ${step.type}`);
    }

    // Handle outputs
    if (step.outputs) {
      const stepOutputs = new Map<string, string>();
      for (const output of step.outputs) {
        const outputPath = `${this.workingDir}/${output.file}`;
        if (existsSync(outputPath)) {
          stepOutputs.set(output.name, outputPath);
          console.log(`   📄 Output saved: ${output.file}`);
        } else {
          console.warn(`   ⚠️  Expected output not found: ${output.file}`);
        }
      }
      this.stepOutputs.set(step.name, stepOutputs);
    }
  }

  private async executeClaudeStep(step: WorkflowStep, timeout: number): Promise<void> {
    if (!step.prompt) {
      throw new Error("Claude step requires a prompt");
    }

    // Expand prompt with input file contents if needed
    let expandedPrompt = step.prompt;
    if (step.inputs) {
      for (const input of step.inputs) {
        const inputStepOutputs = this.stepOutputs.get(input.step);
        if (inputStepOutputs) {
          const inputFile = inputStepOutputs.get(input.output);
          if (inputFile && existsSync(inputFile)) {
            const inputContent = await readFile(inputFile, 'utf-8');
            expandedPrompt += `\n\n## Input from ${input.step}:\n${inputContent}`;
          }
        }
      }
    }

    // Set environment variables for Claude execution
    process.env.INPUT_PROMPT = expandedPrompt;

    // Build Claude args with tool restrictions
    let claudeArgs = "";
    if (step.tools?.allowed) {
      claudeArgs += `--allowedTools '${step.tools.allowed.join(",")}'`;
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

    const claudeResponse = await runClaude(promptConfig.path, {
      claudeArgs: claudeArgs,
      allowedTools: step.tools?.allowed?.join(","),
      disallowedTools: step.tools?.disallowed?.join(","),
    });

    // Save Claude response to all specified output files
    if (step.outputs) {
      for (const output of step.outputs) {
        // Generate workflow-prefixed filename
        const workflowPrefix = this.config.name.toLowerCase().replace(/\s+/g, '-');
        const prefixedFilename = `${workflowPrefix}-${output.file}`;

        // Check if OUTPUT_DIR environment variable is set for consistent output location
        const configuredOutputDir = this.outputDir;
        const outputPath = `${configuredOutputDir}/${prefixedFilename}`;

        // Also create a symlink in the working directory for input dependencies (keep original name for workflow compatibility)
        const workingDirPath = `${this.workingDir}/${output.file}`;

        // Ensure output directory exists
        const outputParentDir = outputPath.substring(0, outputPath.lastIndexOf('/'));
        await mkdir(outputParentDir, { recursive: true });

        await writeFile(outputPath, claudeResponse, 'utf-8');

        // Create symlink in working directory if output was saved elsewhere
        if (configuredOutputDir !== this.workingDir) {
          try {
            await unlink(workingDirPath).catch(() => {}); // Remove existing symlink/file
            await symlink(outputPath, workingDirPath);
            console.log(`   🔗 Created symlink: ${output.file} -> ${outputPath}`);
          } catch (error) {
            console.warn(`   ⚠️  Could not create symlink: ${error}`);
          }
        }

        console.log(`   📄 Claude output saved: ${prefixedFilename}`);
      }
    }
  }

  private async executeShellStep(step: WorkflowStep, timeout: number): Promise<void> {
    if (!step.commands || step.commands.length === 0) {
      throw new Error("Shell step requires commands");
    }

    for (const command of step.commands) {
      console.log(`   🔧 Executing: ${command.substring(0, 100)}${command.length > 100 ? '...' : ''}`);

      try {
        const { stdout, stderr } = await execAsync(command, {
          timeout: timeout * 1000,
          cwd: this.workingDir,
          env: { ...process.env }
        });

        if (stdout) {
          console.log(`   📤 ${stdout.trim()}`);
        }
        if (stderr && !stderr.includes('warning')) {
          console.warn(`   ⚠️  ${stderr.trim()}`);
        }
      } catch (error: any) {
        if (error.code === 'TIMEOUT') {
          throw new Error(`Command timed out after ${timeout} seconds`);
        }
        throw error;
      }
    }
  }
}

// Parse command line arguments
function parseArgs(): CLIOptions {
  const args = process.argv.slice(2);
  const options: CLIOptions = {};

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--list' || arg === '-l') {
      options.list = true;
    } else if (arg === '--target' || arg === '-t') {
      options.target = args[++i];
    } else if (arg === '--output' || arg === '-o') {
      options.output = args[++i];
    } else if (arg === '--config' || arg === '-c') {
      options.config = args[++i];
    } else if (arg === '--batch' || arg === '-b') {
      options.batch = args[++i];
    } else if (arg === '--parallel' || arg === '-p') {
      options.parallel = true;
    } else if (arg === '--timeout') {
      options.timeout = parseInt(args[++i]);
    } else if (!options.workflow && !arg.startsWith('-')) {
      options.workflow = arg;
    }
  }

  return options;
}

// Show help
function showHelp(): void {
  console.log(`
🔧 Enhanced Universal Workflow Runner
====================================

Usage:
  npx tsx src/enhanced-workflow-runner.ts [options] <workflow.yml>

Options:
  -t, --target <dir>     Target directory to analyze (must exist, default: current)
  -o, --output <dir>     Output directory for reports
  -c, --config <file>    JSON configuration file
  -b, --batch <file>     Batch configuration file
  -p, --parallel         Run workflows in parallel
  --timeout <seconds>    Timeout for each step
  -l, --list             List available workflows
  -h, --help             Show this help

Examples:
  # Basic usage
  npx tsx src/enhanced-workflow-runner.ts workflows/release-readiness-intelligence.yml

  # With custom directories
  npx tsx src/enhanced-workflow-runner.ts -t /path/to/project -o ./reports workflows/release-readiness-intelligence.yml

  # Using configuration file
  npx tsx src/enhanced-workflow-runner.ts -c workflow-config.json

  # Batch processing
  npx tsx src/enhanced-workflow-runner.ts -b batch-config.json --parallel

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
    const workflows = stdout.trim().split('\n');

    for (const workflow of workflows) {
      try {
        const content = await readFile(workflow, 'utf-8');
        const config = yaml.load(content) as WorkflowConfig;
        console.log(`  ${workflow}`);
        console.log(`    ${config.description || 'No description'}`);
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
async function processBatchConfig(batchFile: string, parallel: boolean = false): Promise<void> {
  const batchContent = await readFile(batchFile, 'utf-8');
  const batchConfig: BatchConfig = JSON.parse(batchContent);

  console.log(`🚀 Starting batch processing: ${batchConfig.name}`);
  console.log(`📋 Description: ${batchConfig.description || 'N/A'}`);
  console.log(`📊 Projects to process: ${batchConfig.projects.length}`);
  console.log(`⚡ Parallel execution: ${parallel ? 'Enabled' : 'Disabled'}`);
  console.log("");

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

  const processProject = async (project: ProjectConfig) => {
    const workflowFile = project.workflow || batchConfig.defaults.workflow;

    // Expand template variables in output directory
    const outputDir = project.output_dir
      .replace('${output_base}', batchConfig.defaults.output_base)
      .replace('${name}', project.name)
      .replace('${timestamp}', timestamp);

    console.log(`📂 Processing project: ${project.name}`);
    console.log(`   Target: ${project.path}`);
    console.log(`   Output: ${outputDir}`);
    console.log(`   Workflow: ${workflowFile}`);

    try {
      const workflowContent = await readFile(workflowFile, 'utf-8');
      const workflow = yaml.load(workflowContent) as WorkflowConfig;

      const runner = new EnhancedWorkflowRunner(
        workflow,
        project.path,
        outputDir,
        project.config?.custom_params || {}
      );

      await runner.run();
      console.log(`   ✅ Project ${project.name} completed successfully`);
    } catch (error) {
      console.error(`   ❌ Project ${project.name} failed: ${error}`);
      throw error;
    }
  };

  if (parallel) {
    console.log("🔄 Running projects in parallel...");
    await Promise.allSettled(batchConfig.projects.map(processProject));
  } else {
    console.log("🔄 Running projects sequentially...");
    for (const project of batchConfig.projects) {
      await processProject(project);
    }
  }

  console.log("🎉 Batch processing completed!");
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

  if (options.batch) {
    await processBatchConfig(options.batch, options.parallel);
    return;
  }

  if (!options.workflow) {
    console.error("❌ No workflow specified. Use --help for usage information.");
    process.exit(1);
  }

  const workflowFile = options.workflow;
  const workingDir = options.target || process.cwd();

  if (!existsSync(workflowFile)) {
    console.error(`❌ Workflow file not found: ${workflowFile}`);
    process.exit(1);
  }

  try {
    console.log(`📖 Loading workflow: ${workflowFile}`);
    const workflowContent = await readFile(workflowFile, 'utf-8');
    const workflow = yaml.load(workflowContent) as WorkflowConfig;

    console.log(`✅ Workflow loaded: ${workflow.name}`);
    console.log("");

    const runner = new EnhancedWorkflowRunner(
      workflow,
      workingDir,
      options.output
    );
    await runner.run();

    console.log("");
    console.log("🎉 Workflow execution completed successfully!");

  } catch (error) {
    console.error(`❌ Workflow execution failed: ${error}`);
    process.exit(1);
  }
}

// Run main if this file is executed directly
if (require.main === module) {
  main();
}

export { EnhancedWorkflowRunner };