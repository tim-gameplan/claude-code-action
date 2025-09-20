/**
 * YAMLFileManager: Main orchestrator for YAML-driven file management
 * Integrates PathResolver, CategoryManager, and ValidationEngine
 */

import {
  IFileManager,
  FileManagementConfig,
  WorkflowStep,
  FileOutput,
  FileInput,
  ExecutionContext,
  ValidationResult,
  FileMetadata,
  WorkflowManifest,
  FileQuery,
  FileOperationResult,
  BulkFileOperationResult,
  FileManagementError,
} from "./types";

import { PathResolver } from "./core/PathResolver";
import { CategoryManager } from "./core/CategoryManager";
import { ValidationEngine } from "./core/ValidationEngine";
import fs from "fs/promises";
import path from "path";

export class YAMLFileManager implements IFileManager {
  private pathResolver: PathResolver;
  private categoryManager: CategoryManager;
  private validationEngine: ValidationEngine;
  private config: FileManagementConfig;

  constructor(config: FileManagementConfig) {
    this.config = {
      strategy: "structured",
      basePath: "${OUTPUT_DIR}",
      ...config,
    };

    // Initialize core components
    this.pathResolver = new PathResolver({
      templates: this.config.pathTemplates || {
        structured: "${basePath}/${category}/${workflowName}/${timestamp}",
        flat: "${basePath}",
        timestamped: "${basePath}/${timestamp}",
      },
      strategy: this.config.strategy,
      basePath: this.config.basePath,
      categories: this.config.categories || {},
    });

    const categories = this.config.categories || {};
    const defaultCategory =
      Object.keys(categories).length > 0 ? Object.keys(categories)[0] : "data";

    this.categoryManager = new CategoryManager({
      categories,
      defaultCategory,
    });

    this.validationEngine = new ValidationEngine({
      enableFormatChecks: true,
      enableSizeChecks: true,
      enableSchemaValidation: true,
      customValidators: {},
    });
  }

  /**
   * Resolve file path for an output
   */
  resolvePath(output: FileOutput, context: ExecutionContext): string {
    this.validateOutputBasic(output);
    return this.pathResolver.resolvePath(output, context);
  }

  /**
   * Resolve input file path from a previous step
   */
  resolveInputPath(input: FileInput, context: ExecutionContext): string {
    // For now, implement basic lookup - in full implementation,
    // this would query the manifest system
    const stepOutputDir = this.getStepOutputDirectory(input.step, context);
    return path.join(stepOutputDir, input.file);
  }

  /**
   * Generate environment variables for a workflow step
   */
  generateFileVars(
    step: WorkflowStep,
    context: ExecutionContext,
  ): Record<string, string> {
    const vars: Record<string, string> = {};

    // Generate output file variables
    if (step.fileOutputs) {
      for (const output of step.fileOutputs) {
        const filePath = this.resolvePath(output, context);
        const varName = this.generateVariableName("OUTPUT", output.name);
        vars[varName] = filePath;
      }
    }

    // Generate input file variables
    if (step.fileInputs) {
      for (const input of step.fileInputs) {
        const filePath = this.resolveInputPath(input, context);
        vars[input.variable] = filePath;
      }
    }

    // Add category-specific directory variables
    const categories = this.categoryManager.getAllCategories();
    for (const [categoryName, categoryConfig] of Object.entries(categories)) {
      // Defensive check for undefined or null category names
      if (!categoryName || typeof categoryName !== "string") {
        console.warn(
          `Warning: Found invalid category name: ${categoryName}, skipping`,
        );
        continue;
      }

      // Defensive check for undefined or null category config
      if (
        !categoryConfig ||
        typeof categoryConfig !== "object" ||
        !categoryConfig.path
      ) {
        console.warn(
          `Warning: Found invalid category config for '${categoryName}', skipping`,
        );
        continue;
      }

      try {
        const categoryPath = this.pathResolver.resolveTemplate(
          `${this.config.basePath}/${categoryConfig.path}`,
          this.pathResolver["prepareTemplateVariables"](
            { category: categoryName } as FileOutput,
            context,
          ),
        );
        const varName = `WF_CATEGORY_${categoryName.toUpperCase()}`;
        vars[varName] = categoryPath;
      } catch (error) {
        console.warn(
          `Warning: Failed to process category '${categoryName}': ${error.message}`,
        );
        continue;
      }
    }

    return vars;
  }

  /**
   * Ensure directory exists for a file path
   */
  async ensurePath(filePath: string): Promise<void> {
    await this.pathResolver.ensureDirectoryExists(filePath);
  }

  /**
   * Write file with automatic directory creation
   */
  async writeFile(filePath: string, content: string | Buffer): Promise<void> {
    await this.ensurePath(filePath);
    await fs.writeFile(filePath, content);
  }

  /**
   * Read file
   */
  async readFile(filePath: string): Promise<Buffer> {
    return fs.readFile(filePath);
  }

  /**
   * Validate file output
   */
  async validateOutput(
    output: FileOutput,
    filePath?: string,
  ): Promise<ValidationResult> {
    // Validate against category constraints
    const categoryValidation = this.categoryManager.validateFileOutput(output);
    if (!categoryValidation.valid) {
      return categoryValidation;
    }

    // If file path provided, validate the actual file
    if (filePath) {
      return await this.validationEngine.validateOutput(output, filePath);
    }

    return categoryValidation;
  }

  /**
   * Validate file input
   */
  async validateInput(
    input: FileInput,
    filePath: string,
  ): Promise<ValidationResult> {
    try {
      // Check if file exists and is readable
      await fs.access(filePath, fs.constants.R_OK);

      // Basic validation - could be enhanced with input-specific rules
      return {
        valid: true,
        errors: [],
        warnings: [],
      };
    } catch (error) {
      return {
        valid: false,
        errors: [
          {
            code: "INPUT_FILE_NOT_ACCESSIBLE",
            message: `Input file not accessible: ${filePath}`,
            field: "path",
          },
        ],
        warnings: [],
      };
    }
  }

  /**
   * Record file metadata
   */
  async recordFileMetadata(metadata: FileMetadata): Promise<void> {
    // In full implementation, this would write to a metadata store
    // For now, we'll write to a manifest file
    const manifestPath = path.join(
      path.dirname(metadata.path),
      ".workflow-manifest.json",
    );

    try {
      let manifest: any = {};
      try {
        const content = await fs.readFile(manifestPath, "utf8");
        manifest = JSON.parse(content);
      } catch {
        // Manifest doesn't exist yet
      }

      if (!manifest.files) {
        manifest.files = [];
      }

      // Update or add file metadata
      const existingIndex = manifest.files.findIndex(
        (f: any) => f.path === metadata.path,
      );
      if (existingIndex >= 0) {
        manifest.files[existingIndex] = metadata;
      } else {
        manifest.files.push(metadata);
      }

      await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2));
    } catch (error) {
      throw new FileManagementError(
        `Failed to record file metadata: ${error.message}`,
        "METADATA_RECORD_FAILED",
        { metadata, error },
      );
    }
  }

  /**
   * Get file metadata
   */
  async getFileMetadata(filePath: string): Promise<FileMetadata | null> {
    try {
      const manifestPath = path.join(
        path.dirname(filePath),
        ".workflow-manifest.json",
      );

      const content = await fs.readFile(manifestPath, "utf8");
      const manifest = JSON.parse(content);

      return (
        manifest.files?.find((f: FileMetadata) => f.path === filePath) || null
      );
    } catch {
      return null;
    }
  }

  /**
   * Generate workflow manifest
   */
  async generateManifest(context: ExecutionContext): Promise<WorkflowManifest> {
    const manifest: WorkflowManifest = {
      workflowName: context.workflowName,
      version: "1.0", // Would come from workflow definition
      executionId: context.executionId,
      startTime: new Date().toISOString(),
      status: "running",
      steps: [],
      files: [],
      summary: {
        totalSteps: 0,
        completedSteps: 0,
        failedSteps: 0,
        totalFiles: 0,
        totalSize: 0,
        categories: {},
        duration: 0,
      },
    };

    return manifest;
  }

  /**
   * Clean up files based on retention policies
   */
  async cleanupFiles(context: ExecutionContext): Promise<void> {
    if (!this.config.cleanup?.autoCleanup) {
      return;
    }

    const policies = this.config.cleanup.policies || [];

    for (const policy of policies) {
      try {
        await this.applyCleanupPolicy(policy, context);
      } catch (error) {
        console.warn(
          `Cleanup policy failed for category ${policy.category}:`,
          error.message,
        );
      }
    }
  }

  /**
   * Create symlinks for latest files
   */
  async createSymlinks(context: ExecutionContext): Promise<void> {
    if (!this.config.symlinks?.createLatest) {
      return;
    }

    // Implementation would create symlinks to latest execution
    // For now, this is a placeholder
  }

  /**
   * Find files based on query
   */
  async findFiles(query: FileQuery): Promise<FileMetadata[]> {
    // Placeholder implementation
    // Full implementation would query metadata store
    return [];
  }

  /**
   * Get latest files for a workflow
   */
  async getLatestFiles(
    workflowName: string,
    category?: string,
  ): Promise<FileMetadata[]> {
    // Placeholder implementation
    // Full implementation would query metadata store for latest execution
    return [];
  }

  /**
   * Process all outputs for a workflow step
   */
  async processStepOutputs(
    step: WorkflowStep,
    context: ExecutionContext,
  ): Promise<BulkFileOperationResult> {
    const results: FileOperationResult[] = [];

    if (!step.fileOutputs) {
      return {
        results: [],
        summary: { total: 0, succeeded: 0, failed: 0, warnings: 0 },
      };
    }

    for (const output of step.fileOutputs) {
      try {
        const filePath = this.resolvePath(output, context);
        const validation = await this.validateOutput(output, filePath);

        if (validation.valid) {
          const metadata = await this.validationEngine.generateMetadata(
            filePath,
            output,
          );
          await this.recordFileMetadata(metadata);

          results.push({
            success: true,
            filePath,
            metadata,
            warnings: validation.warnings.map((w) => w.message),
          });
        } else {
          results.push({
            success: false,
            filePath,
            errors: validation.errors.map((e) => e.message),
            warnings: validation.warnings.map((w) => w.message),
          });
        }
      } catch (error) {
        results.push({
          success: false,
          filePath: output.name,
          errors: [error.message],
        });
      }
    }

    const summary = {
      total: results.length,
      succeeded: results.filter((r) => r.success).length,
      failed: results.filter((r) => !r.success).length,
      warnings: results.reduce((acc, r) => acc + (r.warnings?.length || 0), 0),
    };

    return { results, summary };
  }

  /**
   * Validate step file dependencies
   */
  async validateStepInputs(
    step: WorkflowStep,
    context: ExecutionContext,
  ): Promise<ValidationResult> {
    const errors: any[] = [];
    const warnings: any[] = [];

    if (!step.fileInputs) {
      return { valid: true, errors, warnings };
    }

    for (const input of step.fileInputs) {
      const filePath = this.resolveInputPath(input, context);
      const validation = await this.validateInput(input, filePath);

      if (!validation.valid && input.required) {
        errors.push(...validation.errors);
      } else if (!validation.valid) {
        warnings.push(...validation.errors);
      }

      warnings.push(...validation.warnings);
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
    };
  }

  // Private helper methods

  private validateOutputBasic(output: FileOutput): void {
    if (!output.name || !output.category) {
      throw new FileManagementError(
        "File output must have name and category",
        "INVALID_OUTPUT_SPEC",
        { output },
      );
    }

    if (!this.categoryManager.hasCategory(output.category)) {
      throw new FileManagementError(
        `Unknown category: ${output.category}`,
        "UNKNOWN_CATEGORY",
        { output },
      );
    }
  }

  private generateVariableName(prefix: string, fileName: string): string {
    if (!fileName || typeof fileName !== "string") {
      throw new Error(
        `File name is undefined or not a string when generating variable name with prefix: ${prefix}. Got: ${typeof fileName} - ${fileName}`,
      );
    }

    // Ensure prefix is also valid
    if (!prefix || typeof prefix !== "string") {
      throw new Error(
        `Prefix is undefined or not a string when generating variable name. Got: ${typeof prefix} - ${prefix}`,
      );
    }

    const sanitizedFileName = fileName
      .replace(/[^a-zA-Z0-9]/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_|_$/g, "");

    if (!sanitizedFileName) {
      throw new Error(
        `Sanitized file name is empty after processing: '${fileName}' with prefix: ${prefix}`,
      );
    }

    return `WF_${prefix}_${sanitizedFileName.toUpperCase()}`;
  }

  private getStepOutputDirectory(
    stepName: string,
    context: ExecutionContext,
  ): string {
    // This would typically query the manifest or execution history
    // For now, return a computed path using the first available category
    const categories = Object.keys(this.config.categories || {});
    const defaultCategory = categories.length > 0 ? categories[0] : "data";

    const dummyOutput: FileOutput = {
      name: "dummy",
      category: defaultCategory,
      required: false,
    };

    const stepContext = { ...context, stepName };
    return path.dirname(
      this.pathResolver.resolvePath(dummyOutput, stepContext),
    );
  }

  private async applyCleanupPolicy(
    policy: any,
    context: ExecutionContext,
  ): Promise<void> {
    // Implementation would find and clean up files based on policy
    // This is a placeholder for the actual cleanup logic
  }
}
