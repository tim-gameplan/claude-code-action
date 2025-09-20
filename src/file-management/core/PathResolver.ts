/**
 * PathResolver: Handles path template resolution and file path generation
 * Core component of the YAML-driven file management system
 */

import path from "path";
import {
  PathResolverConfig,
  FileOutput,
  ExecutionContext,
  TemplateVariables,
  PathResolutionError,
  FileManagementStrategy,
} from "../types";

export class PathResolver {
  private config: PathResolverConfig;

  constructor(config: PathResolverConfig) {
    this.config = config;
  }

  /**
   * Resolve a complete file path for a given output and context
   */
  resolvePath(output: FileOutput, context: ExecutionContext): string {
    try {
      // Get the appropriate template based on strategy
      const template = this.getTemplate(this.config.strategy);

      // Prepare template variables
      const variables = this.prepareTemplateVariables(output, context);

      // Resolve the template
      const resolvedPath = this.resolveTemplate(template, variables);

      // Ensure the path is absolute
      const absolutePath = path.isAbsolute(resolvedPath)
        ? resolvedPath
        : path.resolve(process.cwd(), resolvedPath);

      // Combine with filename
      return path.join(absolutePath, output.name);
    } catch (error) {
      throw new PathResolutionError(
        `Failed to resolve path for output ${output.name}: ${error.message}`,
        this.getTemplate(this.config.strategy),
        { output, context },
      );
    }
  }

  /**
   * Resolve a template string with variables
   */
  resolveTemplate(template: string, variables: TemplateVariables): string {
    let resolved = template;

    // Replace all template variables
    for (const [key, value] of Object.entries(variables)) {
      const pattern = new RegExp(`\\$\\{${key}\\}`, "g");
      resolved = resolved.replace(pattern, value);
    }

    // Check for unresolved variables
    const unresolvedVars = resolved.match(/\$\{[^}]+\}/g);
    if (unresolvedVars) {
      throw new PathResolutionError(
        `Unresolved template variables: ${unresolvedVars.join(", ")}`,
        template,
        { variables },
      );
    }

    // Normalize path separators
    resolved = resolved.replace(/[/\\]+/g, path.sep);

    // Remove trailing separators except for root
    resolved = resolved.replace(new RegExp(`\\${path.sep}+$`), "");
    if (resolved === "") resolved = path.sep;

    return resolved;
  }

  /**
   * Get category path from configuration
   */
  private getCategoryPath(categoryName: string): string {
    const category = this.config.categories[categoryName];
    if (!category) {
      throw new PathResolutionError(`Unknown category: ${categoryName}`, "", {
        categoryName,
        availableCategories: Object.keys(this.config.categories),
      });
    }
    return category.path;
  }

  /**
   * Get the appropriate template for the current strategy
   */
  private getTemplate(strategy: FileManagementStrategy): string {
    const templates = this.config.templates;

    switch (strategy) {
      case "unified":
        return templates.flat || "${basePath}";

      case "structured":
        return (
          templates.structured ||
          "${basePath}/${category}/${workflowName}/${timestamp}"
        );

      case "legacy":
        // For legacy compatibility, use flat structure
        return templates.flat || "${basePath}";

      case "hybrid":
        // Use structured by default for hybrid, but allow override
        return (
          templates.custom ||
          templates.structured ||
          "${basePath}/${category}/${workflowName}/${timestamp}"
        );

      default:
        throw new PathResolutionError(
          `Unknown file management strategy: ${strategy}`,
          "",
          { strategy },
        );
    }
  }

  /**
   * Prepare all template variables for path resolution
   */
  private prepareTemplateVariables(
    output: FileOutput,
    context: ExecutionContext,
  ): TemplateVariables {
    // Sanitize names for file system compatibility
    const sanitizedWorkflowName = this.sanitizeForPath(context.workflowName);
    const sanitizedStepName = context.stepName
      ? this.sanitizeForPath(context.stepName)
      : "";

    // Get category path from configuration, fallback to category name
    const categoryPath = this.getCategoryPath(output.category);
    const sanitizedCategory = this.sanitizeForPath(categoryPath);

    return {
      // Core paths
      basePath: context.outputDir || this.config.basePath,
      category: sanitizedCategory,

      // Workflow context
      workflowName: sanitizedWorkflowName,
      stepName: sanitizedStepName,
      executionId: context.executionId,

      // Time-based variables
      timestamp: context.timestamp,
      date: context.date,
      time: context.time,

      // Environment variables (with fallbacks)
      ...this.resolveEnvironmentVariables(context),

      // Custom variables from context
      ...context.variables,
    };
  }

  /**
   * Resolve environment variables with fallbacks
   */
  private resolveEnvironmentVariables(
    context: ExecutionContext,
  ): Record<string, string> {
    return {
      OUTPUT_DIR: context.outputDir || process.env.OUTPUT_DIR || "./outputs",
      WORKFLOW_OUTPUT_DIR:
        context.outputDir || process.env.WORKFLOW_OUTPUT_DIR || "./outputs",
      CLAUDE_OUTPUT_DIR: process.env.CLAUDE_OUTPUT_DIR || "./outputs",
      HOME: process.env.HOME || process.env.USERPROFILE || "~",
      PWD: process.cwd(),
      TMPDIR: process.env.TMPDIR || process.env.TMP || "/tmp",
    };
  }

  /**
   * Sanitize strings for safe file system usage
   */
  private sanitizeForPath(input: string): string {
    return input
      .toLowerCase()
      .replace(/[^a-z0-9-_.]/g, "-") // Replace invalid chars with hyphens
      .replace(/-+/g, "-") // Collapse multiple hyphens
      .replace(/^-|-$/g, "") // Remove leading/trailing hyphens
      .substring(0, 50); // Limit length
  }

  /**
   * Generate a timestamped directory name
   */
  generateTimestamp(format: "iso" | "compact" | "date-only" = "iso"): string {
    const now = new Date();

    switch (format) {
      case "iso":
        return now
          .toISOString()
          .replace(/[:.]/g, "-")
          .replace(/T/, "_")
          .split(".")[0];

      case "compact":
        return now
          .toISOString()
          .replace(/[-:.T]/g, "")
          .split(".")[0];

      case "date-only":
        return now.toISOString().split("T")[0];

      default:
        return now.toISOString();
    }
  }

  /**
   * Validate a template string
   */
  validateTemplate(template: string): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    // Check for basic syntax
    const braceMatches = template.match(/\${[^}]*}/g) || [];
    for (const match of braceMatches) {
      const varName = match.slice(2, -1);
      if (!varName.trim()) {
        errors.push(`Empty variable in template: ${match}`);
      }
      if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(varName)) {
        errors.push(`Invalid variable name: ${varName}`);
      }
    }

    // Check for unclosed braces
    const openBraces = (template.match(/\${/g) || []).length;
    const closeBraces = (template.match(/}/g) || []).length;
    if (openBraces !== closeBraces) {
      errors.push("Mismatched braces in template");
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Get all variables used in a template
   */
  extractTemplateVariables(template: string): string[] {
    const matches = template.match(/\${([^}]+)}/g) || [];
    return matches.map((match) => match.slice(2, -1));
  }

  /**
   * Create a directory structure for a given path
   */
  async ensureDirectoryExists(filePath: string): Promise<void> {
    const { promises: fs } = await import("fs");
    const dir = path.dirname(filePath);

    try {
      await fs.access(dir);
    } catch {
      await fs.mkdir(dir, { recursive: true });
    }
  }

  /**
   * Get relative path from base to target
   */
  getRelativePath(basePath: string, targetPath: string): string {
    return path.relative(basePath, targetPath);
  }

  /**
   * Check if a path is within the allowed base directory
   */
  isPathSafe(filePath: string, basePath: string): boolean {
    const resolvedPath = path.resolve(filePath);
    const resolvedBase = path.resolve(basePath);

    return resolvedPath.startsWith(resolvedBase);
  }

  /**
   * Generate a unique execution ID
   */
  generateExecutionId(): string {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substr(2, 9);
    return `${timestamp}-${random}`;
  }

  /**
   * Parse duration string to milliseconds
   */
  parseDuration(duration: string): number {
    const match = duration.match(/^(\d+)([dwmy])$/);
    if (!match) {
      throw new Error(`Invalid duration format: ${duration}`);
    }

    const value = parseInt(match[1]);
    const unit = match[2];

    const multipliers = {
      d: 24 * 60 * 60 * 1000, // days
      w: 7 * 24 * 60 * 60 * 1000, // weeks
      m: 30 * 24 * 60 * 60 * 1000, // months (approximate)
      y: 365 * 24 * 60 * 60 * 1000, // years (approximate)
    };

    return value * multipliers[unit as keyof typeof multipliers];
  }

  /**
   * Check if a file is older than the specified duration
   */
  async isFileOlderThan(filePath: string, duration: string): Promise<boolean> {
    const { promises: fs } = await import("fs");

    try {
      const stats = await fs.stat(filePath);
      const ageMs = Date.now() - stats.mtime.getTime();
      const thresholdMs = this.parseDuration(duration);

      return ageMs > thresholdMs;
    } catch {
      // File doesn't exist, consider it "old"
      return true;
    }
  }
}
