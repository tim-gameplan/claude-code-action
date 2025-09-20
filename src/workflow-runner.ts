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

class WorkflowRunner {
  private config: WorkflowConfig;
  private workingDir: string;
  private stepOutputs: Map<string, Map<string, string>> = new Map();

  constructor(config: WorkflowConfig, workingDir: string = process.cwd()) {
    this.config = config;
    this.workingDir = workingDir;
  }

  async run(): Promise<void> {
    console.log(`🚀 Starting workflow: ${this.config.name}`);
    console.log(`📋 Description: ${this.config.description || "N/A"}`);
    console.log(`📁 Working directory: ${this.workingDir}`);
    console.log("");

    // Set up consistent OUTPUT_DIR for all steps
    const baseOutputDir =
      process.env.CLAUDE_OUTPUT_DIR || `${process.env.HOME}/security-analysis`;
    const projectName =
      process.env.PROJECT_NAME || require("path").basename(this.workingDir);
    const timestamp = new Date()
      .toISOString()
      .replace(/[:.]/g, "-")
      .slice(0, 19);
    const outputDir = `${baseOutputDir}/${projectName}_${timestamp}`;

    // Ensure output directory exists
    await mkdir(outputDir, { recursive: true });

    // Set OUTPUT_DIR environment variable for all subsequent steps
    process.env.OUTPUT_DIR = outputDir;

    console.log(`📂 Output directory: ${outputDir}`);
    console.log("");

    // Setup Claude Code
    await setupClaudeCodeSettings();
    validateEnvironmentVariables();

    // Execute steps sequentially
    for (let i = 0; i < this.config.steps.length; i++) {
      const step = this.config.steps[i];
      if (!step) {
        throw new Error(`Step at index ${i} is undefined`);
      }
      console.log(`📋 Step ${i + 1}/${this.config.steps.length}: ${step.name}`);
      console.log(`   ${step.description || "No description"}`);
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
  }

  private async executeStep(step: WorkflowStep): Promise<void> {
    const timeout = this.config.config?.timeout || 300;

    if (step.type === "claude") {
      await this.executeClaudeStep(step);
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

  private async executeClaudeStep(step: WorkflowStep): Promise<void> {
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
            const inputContent = await readFile(inputFile, "utf-8");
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
        const workflowPrefix = this.config.name
          .toLowerCase()
          .replace(/\s+/g, "-");
        const prefixedFilename = `${workflowPrefix}-${output.file}`;

        // Check if OUTPUT_DIR environment variable is set for consistent output location
        const configuredOutputDir = process.env.OUTPUT_DIR || this.workingDir;
        const outputPath = `${configuredOutputDir}/${prefixedFilename}`;

        // Also create a symlink in the working directory for input dependencies (keep original name for workflow compatibility)
        const workingDirPath = `${this.workingDir}/${output.file}`;

        // Ensure output directory exists
        const outputParentDir = outputPath.substring(
          0,
          outputPath.lastIndexOf("/"),
        );
        await mkdir(outputParentDir, { recursive: true });

        await writeFile(outputPath, claudeResponse, "utf-8");

        // Create symlink in working directory if output was saved elsewhere
        if (configuredOutputDir !== this.workingDir) {
          try {
            await unlink(workingDirPath).catch(() => {}); // Remove existing symlink/file
            await symlink(outputPath, workingDirPath);
            console.log(
              `   🔗 Created symlink: ${output.file} -> ${outputPath}`,
            );
          } catch (error) {
            console.warn(`   ⚠️  Could not create symlink: ${error}`);
          }
        }

        console.log(`   📄 Claude output saved: ${prefixedFilename}`);
      }
    }
  }

  private async executeShellStep(
    step: WorkflowStep,
    timeout: number,
  ): Promise<void> {
    if (!step.commands || step.commands.length === 0) {
      throw new Error("Shell step requires commands");
    }

    for (const command of step.commands) {
      console.log(`   🔧 Executing: ${command}`);
      try {
        const { stdout, stderr } = await execAsync(command, {
          cwd: this.workingDir,
          timeout: timeout * 1000,
        });

        if (stdout) console.log(`   📤 ${stdout.trim()}`);
        if (stderr) console.warn(`   ⚠️  ${stderr.trim()}`);
      } catch (error: any) {
        // Don't fail for non-zero exit codes if command ends with "|| true"
        if (!command.includes("|| true")) {
          throw error;
        }
        console.log(`   ⚠️  Command exited with non-zero code (ignored)`);
      }
    }
  }
}

// CLI Interface
async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
    console.log("🔧 Universal Workflow Runner");
    console.log("============================");
    console.log("");
    console.log("Usage:");
    console.log(
      "  npx tsx src/workflow-runner.ts <workflow.yml> [working-directory]",
    );
    console.log("");
    console.log("Examples:");
    console.log("  npx tsx src/workflow-runner.ts workflows/security-scan.yml");
    console.log(
      "  npx tsx src/workflow-runner.ts workflows/code-quality.yml /path/to/project",
    );
    console.log("");
    console.log("Available workflows:");
    console.log(
      "  workflows/security-scan.yml   - Security vulnerability analysis",
    );
    console.log(
      "  workflows/code-quality.yml    - Code quality and architecture review",
    );
    console.log("");
    process.exit(0);
  }

  const workflowFile = args[0];
  if (!workflowFile) {
    console.error("❌ Workflow file argument is required");
    process.exit(1);
  }

  const workingDir = args[1] || process.cwd();

  if (!existsSync(workflowFile)) {
    console.error(`❌ Workflow file not found: ${workflowFile}`);
    process.exit(1);
  }

  try {
    console.log(`📖 Loading workflow: ${workflowFile}`);
    const workflowContent = await readFile(workflowFile, "utf-8");
    const workflow = yaml.load(workflowContent) as WorkflowConfig;

    console.log(`✅ Workflow loaded: ${workflow.name}`);
    console.log("");

    const runner = new WorkflowRunner(workflow, workingDir);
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

export type { WorkflowConfig, WorkflowStep };
export { WorkflowRunner };
