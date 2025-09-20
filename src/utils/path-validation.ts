#!/usr/bin/env tsx

import * as fs from "fs/promises";
import { existsSync } from "fs";
// import * as pathModule from 'path';
import * as yaml from "js-yaml";

/**
 * Path Configuration Validation System
 *
 * Provides strict validation with NO FALLBACKS.
 * Fails fast with clear, actionable error messages.
 */

export enum ValidationSeverity {
  CRITICAL = "critical", // Blocks execution
  WARNING = "warning", // Logs warning but continues
  INFO = "info", // Informational only
}

export interface ValidationIssue {
  code: string;
  severity: ValidationSeverity;
  message: string;
  location: string;
  suggestion?: string;
  documentationUrl?: string;
}

export class ValidationResult {
  constructor(
    public issues: ValidationIssue[],
    public warnings: ValidationIssue[],
    public info: ValidationIssue[],
  ) {}

  hasCriticalIssues(): boolean {
    return this.issues.length > 0;
  }

  hasWarnings(): boolean {
    return this.warnings.length > 0;
  }

  hasInfo(): boolean {
    return this.info.length > 0;
  }

  getSummary(): string {
    return `${this.issues.length} critical issues, ${this.warnings.length} warnings, ${this.info.length} info`;
  }

  getAllIssues(): ValidationIssue[] {
    return [...this.issues, ...this.warnings, ...this.info];
  }
}

export class ValidationError extends Error {
  constructor(
    message: string,
    public validationResult: ValidationResult,
  ) {
    super(message);
    this.name = "ValidationError";
  }
}

/**
 * Predefined validation error types
 */
export class PathValidationErrors {
  static readonly HARDCODED_USER_PATH = {
    code: "HARDCODED_USER_PATH",
    message: "Contains user-specific absolute paths (e.g., /Users/username/)",
    severity: ValidationSeverity.CRITICAL,
    suggestion: "Use relative paths or remove hardcoded paths entirely",
  };

  static readonly LEGACY_ENV_VAR = {
    code: "LEGACY_ENV_VAR",
    message:
      "Uses deprecated environment variables ($OUTPUT_DIR, $CLAUDE_OUTPUT_DIR)",
    severity: ValidationSeverity.WARNING,
    suggestion:
      "Remove manual environment variable usage - Universal Path Manager handles this",
  };

  static readonly SYMLINK_DEPENDENCY = {
    code: "SYMLINK_DEPENDENCY",
    message: "Relies on fragile symlink creation patterns",
    severity: ValidationSeverity.CRITICAL,
    suggestion:
      "Remove symlink creation - Universal Path Manager provides direct access",
  };

  static readonly INCONSISTENT_NAMING = {
    code: "INCONSISTENT_NAMING",
    message: "Uses non-standard file naming patterns",
    severity: ValidationSeverity.WARNING,
    suggestion: "Follow Universal Path Manager naming conventions",
  };

  static readonly MISSING_OUTPUT_SPEC = {
    code: "MISSING_OUTPUT_SPEC",
    message: "Workflow step lacks proper output specification",
    severity: ValidationSeverity.CRITICAL,
    suggestion: "Add outputs section with proper file specifications",
  };

  static readonly ABSOLUTE_PATH_IN_CONFIG = {
    code: "ABSOLUTE_PATH_IN_CONFIG",
    message: "Batch configuration contains absolute paths",
    severity: ValidationSeverity.CRITICAL,
    suggestion: "Use relative paths or remove output_dir specifications",
  };

  static readonly INVALID_WORKFLOW_NAME = {
    code: "INVALID_WORKFLOW_NAME",
    message: "Workflow name contains invalid characters",
    severity: ValidationSeverity.CRITICAL,
    suggestion: "Use only alphanumeric characters, hyphens, and underscores",
  };

  static readonly COMPLEX_PATH_LOGIC = {
    code: "COMPLEX_PATH_LOGIC",
    message: "Contains complex path resolution logic that should be simplified",
    severity: ValidationSeverity.WARNING,
    suggestion: "Let Universal Path Manager handle path resolution",
  };
}

/**
 * Main path configuration validator
 */
export class PathConfigurationValidator {
  private readonly HARDCODED_PATH_PATTERNS = [
    /\/Users\/[^\/\s]+/g, // /Users/username
    /\/home\/[^\/\s]+/g, // /home/username
    /C:\\Users\\[^\\s]+/g, // C:\Users\username
    /\/var\/folders\/[^\/\s]+/g, // /var/folders/temp
    /~\/[^\/\s]+/g, // ~/path
  ];

  private readonly LEGACY_ENV_PATTERNS = [
    /\$\{?OUTPUT_DIR\}?/g,
    /\$\{?CLAUDE_OUTPUT_DIR\}?/g,
    /\$OUTPUT_DIR/g,
    /\$CLAUDE_OUTPUT_DIR/g,
  ];

  private readonly SYMLINK_PATTERNS = [/ln\s+-sf?/g, /symlink/g, /readlink/g];

  /**
   * Validate workflow YAML file
   */
  async validateWorkflowFile(workflowPath: string): Promise<ValidationResult> {
    const issues: ValidationIssue[] = [];
    const warnings: ValidationIssue[] = [];
    const info: ValidationIssue[] = [];

    try {
      if (!existsSync(workflowPath)) {
        issues.push({
          code: "FILE_NOT_FOUND",
          severity: ValidationSeverity.CRITICAL,
          message: `Workflow file does not exist: ${workflowPath}`,
          location: workflowPath,
        });
        return new ValidationResult(issues, warnings, info);
      }

      const content = await fs.readFile(workflowPath, "utf-8");
      const lines = content.split("\n");

      // Parse YAML to validate structure
      let workflowConfig: any;
      try {
        workflowConfig = yaml.load(content);
      } catch (error) {
        issues.push({
          code: "INVALID_YAML",
          severity: ValidationSeverity.CRITICAL,
          message: `Invalid YAML syntax: ${error}`,
          location: workflowPath,
        });
        return new ValidationResult(issues, warnings, info);
      }

      // Validate workflow structure
      this.validateWorkflowStructure(
        workflowConfig,
        workflowPath,
        issues,
        warnings,
        info,
      );

      // Check each line for problematic patterns
      lines.forEach((line, index) => {
        const lineNumber = index + 1;
        const location = `${workflowPath}:${lineNumber}`;

        // Check for hardcoded paths
        this.HARDCODED_PATH_PATTERNS.forEach((pattern) => {
          const matches = line.match(pattern);
          if (matches) {
            issues.push({
              ...PathValidationErrors.HARDCODED_USER_PATH,
              location,
              message: `${PathValidationErrors.HARDCODED_USER_PATH.message}: "${matches[0]}"`,
            });
          }
        });

        // Check for legacy environment variables
        this.LEGACY_ENV_PATTERNS.forEach((pattern) => {
          const matches = line.match(pattern);
          if (matches) {
            warnings.push({
              ...PathValidationErrors.LEGACY_ENV_VAR,
              location,
              message: `${PathValidationErrors.LEGACY_ENV_VAR.message}: "${matches[0]}"`,
            });
          }
        });

        // Check for symlink dependencies
        this.SYMLINK_PATTERNS.forEach((pattern) => {
          const matches = line.match(pattern);
          if (matches) {
            issues.push({
              ...PathValidationErrors.SYMLINK_DEPENDENCY,
              location,
              message: `${PathValidationErrors.SYMLINK_DEPENDENCY.message}: "${matches[0]}"`,
            });
          }
        });

        // Check for complex path logic
        if (this.containsComplexPathLogic(line)) {
          warnings.push({
            ...PathValidationErrors.COMPLEX_PATH_LOGIC,
            location,
            message: `${PathValidationErrors.COMPLEX_PATH_LOGIC.message}`,
          });
        }
      });
    } catch (error) {
      issues.push({
        code: "VALIDATION_ERROR",
        severity: ValidationSeverity.CRITICAL,
        message: `Error validating workflow file: ${error}`,
        location: workflowPath,
      });
    }

    return new ValidationResult(issues, warnings, info);
  }

  /**
   * Validate batch configuration JSON file
   */
  async validateBatchConfiguration(
    batchPath: string,
  ): Promise<ValidationResult> {
    const issues: ValidationIssue[] = [];
    const warnings: ValidationIssue[] = [];
    const info: ValidationIssue[] = [];

    try {
      if (!existsSync(batchPath)) {
        issues.push({
          code: "FILE_NOT_FOUND",
          severity: ValidationSeverity.CRITICAL,
          message: `Batch configuration file does not exist: ${batchPath}`,
          location: batchPath,
        });
        return new ValidationResult(issues, warnings, info);
      }

      const content = await fs.readFile(batchPath, "utf-8");
      let batchConfig: any;

      try {
        batchConfig = JSON.parse(content);
      } catch (error) {
        issues.push({
          code: "INVALID_JSON",
          severity: ValidationSeverity.CRITICAL,
          message: `Invalid JSON syntax: ${error}`,
          location: batchPath,
        });
        return new ValidationResult(issues, warnings, info);
      }

      // Validate batch configuration structure
      this.validateBatchStructure(
        batchConfig,
        batchPath,
        issues,
        warnings,
        info,
      );

      // Check for absolute paths in OUTPUT configuration (not workflow paths)
      // Workflow paths can be absolute for reliability, but output paths should be relative
      if (batchConfig.defaults && batchConfig.defaults.output_base) {
        this.HARDCODED_PATH_PATTERNS.forEach((pattern) => {
          const matches = batchConfig.defaults.output_base.match(pattern);
          if (matches) {
            issues.push({
              ...PathValidationErrors.ABSOLUTE_PATH_IN_CONFIG,
              location: batchPath,
              message: `${PathValidationErrors.ABSOLUTE_PATH_IN_CONFIG.message} in output_base: "${matches[0]}"`,
            });
          }
        });
      }

      // Check project output_dir fields for absolute paths
      if (batchConfig.projects && Array.isArray(batchConfig.projects)) {
        batchConfig.projects.forEach((project: any, index: number) => {
          if (project.output_dir) {
            this.HARDCODED_PATH_PATTERNS.forEach((pattern) => {
              const matches = project.output_dir.match(pattern);
              if (matches) {
                issues.push({
                  ...PathValidationErrors.ABSOLUTE_PATH_IN_CONFIG,
                  location: `${batchPath}:projects[${index}]`,
                  message: `${PathValidationErrors.ABSOLUTE_PATH_IN_CONFIG.message} in output_dir: "${matches[0]}"`,
                });
              }
            });
          }
        });
      }
    } catch (error) {
      issues.push({
        code: "VALIDATION_ERROR",
        severity: ValidationSeverity.CRITICAL,
        message: `Error validating batch configuration: ${error}`,
        location: batchPath,
      });
    }

    return new ValidationResult(issues, warnings, info);
  }

  /**
   * Validate workflow structure
   */
  public validateWorkflowStructure(
    config: any,
    filePath: string,
    issues: ValidationIssue[],
    warnings: ValidationIssue[],
    info: ValidationIssue[],
  ): void {
    // Check required fields
    if (!config.name) {
      issues.push({
        code: "MISSING_WORKFLOW_NAME",
        severity: ValidationSeverity.CRITICAL,
        message: 'Workflow is missing required "name" field',
        location: filePath,
      });
    } else if (
      typeof config.name === "string" &&
      this.containsInvalidCharacters(config.name)
    ) {
      issues.push({
        ...PathValidationErrors.INVALID_WORKFLOW_NAME,
        location: filePath,
      });
    }

    if (!config.steps || !Array.isArray(config.steps)) {
      issues.push({
        code: "MISSING_STEPS",
        severity: ValidationSeverity.CRITICAL,
        message: 'Workflow is missing required "steps" array',
        location: filePath,
      });
      return;
    }

    // Validate each step
    config.steps.forEach((step: any, index: number) => {
      const stepLocation = `${filePath}:step[${index}]`;

      if (!step.name) {
        issues.push({
          code: "MISSING_STEP_NAME",
          severity: ValidationSeverity.CRITICAL,
          message: `Step ${index} is missing required "name" field`,
          location: stepLocation,
        });
      }

      if (!step.type) {
        issues.push({
          code: "MISSING_STEP_TYPE",
          severity: ValidationSeverity.CRITICAL,
          message: `Step ${index} is missing required "type" field`,
          location: stepLocation,
        });
      }

      // For Claude steps, check for outputs
      if (
        step.type === "claude" &&
        (!step.outputs ||
          !Array.isArray(step.outputs) ||
          step.outputs.length === 0)
      ) {
        warnings.push({
          ...PathValidationErrors.MISSING_OUTPUT_SPEC,
          location: stepLocation,
          message: `Claude step "${step.name}" should specify outputs for proper path management`,
        });
      }
    });
  }

  /**
   * Validate batch configuration structure
   */
  private validateBatchStructure(
    config: any,
    filePath: string,
    issues: ValidationIssue[],
    warnings: ValidationIssue[],
    info: ValidationIssue[],
  ): void {
    if (!config.name) {
      issues.push({
        code: "MISSING_BATCH_NAME",
        severity: ValidationSeverity.CRITICAL,
        message: 'Batch configuration is missing required "name" field',
        location: filePath,
      });
    }

    if (!config.projects || !Array.isArray(config.projects)) {
      issues.push({
        code: "MISSING_PROJECTS",
        severity: ValidationSeverity.CRITICAL,
        message: 'Batch configuration is missing required "projects" array',
        location: filePath,
      });
      return;
    }

    // Validate each project
    config.projects.forEach((project: any, index: number) => {
      const projectLocation = `${filePath}:projects[${index}]`;

      if (!project.name) {
        issues.push({
          code: "MISSING_PROJECT_NAME",
          severity: ValidationSeverity.CRITICAL,
          message: `Project ${index} is missing required "name" field`,
          location: projectLocation,
        });
      }

      if (!project.path) {
        issues.push({
          code: "MISSING_PROJECT_PATH",
          severity: ValidationSeverity.CRITICAL,
          message: `Project ${index} is missing required "path" field`,
          location: projectLocation,
        });
      }

      // Check for deprecated output_dir field
      if (project.output_dir) {
        warnings.push({
          code: "DEPRECATED_OUTPUT_DIR",
          severity: ValidationSeverity.WARNING,
          message:
            'Project specifies deprecated "output_dir" field - Universal Path Manager handles this automatically',
          location: projectLocation,
          suggestion: "Remove output_dir field from project configuration",
        });
      }
    });
  }

  /**
   * Check if line contains complex path logic
   */
  private containsComplexPathLogic(line: string): boolean {
    const complexPatterns = [
      /if.*OUTPUT_DIR.*then/i,
      /mkdir.*\$\{.*\}/,
      /basename.*pwd/,
      /date.*\+.*\%/,
    ];

    return complexPatterns.some((pattern) => pattern.test(line));
  }

  /**
   * Check if name contains invalid characters
   */
  private containsInvalidCharacters(name: string): boolean {
    // Allow alphanumeric, hyphens, underscores, and spaces
    return !/^[a-zA-Z0-9\-_ ]+$/.test(name);
  }
}

/**
 * Batch configuration validator
 */
export class BatchConfigValidator extends PathConfigurationValidator {
  async validate(batchPath: string): Promise<ValidationResult> {
    return this.validateBatchConfiguration(batchPath);
  }
}

/**
 * Workflow configuration validator
 */
export class WorkflowConfigValidator extends PathConfigurationValidator {
  async validate(workflowPath: string): Promise<ValidationResult> {
    return this.validateWorkflowFile(workflowPath);
  }

  validateConfig(config: any): ValidationResult {
    const issues: ValidationIssue[] = [];
    const warnings: ValidationIssue[] = [];
    const info: ValidationIssue[] = [];

    this.validateWorkflowStructure(
      config,
      "<in-memory>",
      issues,
      warnings,
      info,
    );
    return new ValidationResult(issues, warnings, info);
  }
}
