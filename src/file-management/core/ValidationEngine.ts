/**
 * ValidationEngine: Handles file validation, format checking, and constraint enforcement
 * Validates files against YAML specifications and category requirements
 */

import fs from "fs/promises";
import path from "path";
import {
  ValidationEngineConfig,
  FileOutput,
  ValidationResult,
  ValidationError,
  ValidationWarning,
  FileMetadata,
} from "../types";

export class ValidationEngine {
  private config: ValidationEngineConfig;
  private formatValidators: Map<string, (content: string) => ValidationResult>;

  constructor(config: ValidationEngineConfig) {
    this.config = config;
    this.formatValidators = new Map();
    this.initializeFormatValidators();
  }

  /**
   * Validate a file output against its specification
   */
  async validateOutput(
    output: FileOutput,
    filePath: string,
  ): Promise<ValidationResult> {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    try {
      // Check if file exists
      const exists = await this.fileExists(filePath);
      if (!exists) {
        if (output.required) {
          errors.push({
            code: "FILE_NOT_FOUND",
            message: `Required file not found: ${filePath}`,
            field: "path",
          });
        }
        return { valid: errors.length === 0, errors, warnings };
      }

      // Get file stats
      const stats = await fs.stat(filePath);

      // Validate file size
      if (
        output.validation?.minSize &&
        stats.size < output.validation.minSize
      ) {
        errors.push({
          code: "FILE_TOO_SMALL",
          message: `File size ${stats.size} bytes is below minimum ${output.validation.minSize} bytes`,
          field: "size",
        });
      }

      if (output.validation?.maxSize) {
        const maxBytes = this.parseSize(output.validation.maxSize);
        if (stats.size > maxBytes) {
          errors.push({
            code: "FILE_TOO_LARGE",
            message: `File size ${stats.size} bytes exceeds maximum ${maxBytes} bytes`,
            field: "size",
          });
        }
      }

      // Validate format if enabled and specified
      if (
        this.config.enableFormatChecks &&
        output.format &&
        output.validation?.formatCheck !== false
      ) {
        const formatValidation = await this.validateFormat(
          filePath,
          output.format,
        );
        errors.push(...formatValidation.errors);
        warnings.push(...formatValidation.warnings);
      }

      // Run schema validation if specified
      if (
        this.config.enableSchemaValidation &&
        output.validation?.schemaValidation
      ) {
        const schemaValidation = await this.validateSchema(
          filePath,
          output.validation.schemaValidation,
        );
        errors.push(...schemaValidation.errors);
        warnings.push(...schemaValidation.warnings);
      }

      // Run custom validation if specified
      if (output.validation?.customValidation) {
        const customValidation = await this.runCustomValidation(
          filePath,
          output.validation.customValidation,
        );
        errors.push(...customValidation.errors);
        warnings.push(...customValidation.warnings);
      }

      // Check for suspicious file characteristics
      const suspiciousChecks = await this.checkSuspiciousCharacteristics(
        filePath,
        stats,
      );
      warnings.push(...suspiciousChecks);
    } catch (error) {
      errors.push({
        code: "VALIDATION_ERROR",
        message: `Validation failed: ${error.message}`,
        field: "general",
      });
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * Validate file format
   */
  async validateFormat(
    filePath: string,
    expectedFormat: string,
  ): Promise<ValidationResult> {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    try {
      const normalizedFormat = expectedFormat.toLowerCase().replace(/^\./, "");

      // Check file extension
      const fileExtension = path
        .extname(filePath)
        .toLowerCase()
        .replace(/^\./, "");
      if (fileExtension !== normalizedFormat) {
        warnings.push({
          code: "EXTENSION_MISMATCH",
          message: `File extension '${fileExtension}' doesn't match expected format '${normalizedFormat}'`,
          field: "extension",
        });
      }

      // Validate content format
      if (this.formatValidators.has(normalizedFormat)) {
        const content = await fs.readFile(filePath, "utf8");
        const validator = this.formatValidators.get(normalizedFormat)!;
        const contentValidation = validator(content);

        errors.push(...contentValidation.errors);
        warnings.push(...contentValidation.warnings);
      }
    } catch (error) {
      errors.push({
        code: "FORMAT_VALIDATION_ERROR",
        message: `Format validation failed: ${error.message}`,
        field: "format",
      });
    }

    return { valid: errors.length === 0, errors, warnings };
  }

  /**
   * Validate against JSON schema
   */
  async validateSchema(
    filePath: string,
    schemaPath: string,
  ): Promise<ValidationResult> {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    try {
      // This would integrate with a JSON schema validation library
      // For now, just check if schema file exists
      const schemaExists = await this.fileExists(schemaPath);
      if (!schemaExists) {
        errors.push({
          code: "SCHEMA_NOT_FOUND",
          message: `Schema file not found: ${schemaPath}`,
          field: "schema",
        });
        return { valid: false, errors, warnings };
      }

      // TODO: Implement actual schema validation using ajv or similar
      warnings.push({
        code: "SCHEMA_VALIDATION_NOT_IMPLEMENTED",
        message: "Schema validation not yet implemented",
        field: "schema",
      });
    } catch (error) {
      errors.push({
        code: "SCHEMA_VALIDATION_ERROR",
        message: `Schema validation failed: ${error.message}`,
        field: "schema",
      });
    }

    return { valid: errors.length === 0, errors, warnings };
  }

  /**
   * Run custom validation command/script
   */
  async runCustomValidation(
    filePath: string,
    validationCommand: string,
  ): Promise<ValidationResult> {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    try {
      const { exec } = await import("child_process");
      const { promisify } = await import("util");
      const execAsync = promisify(exec);

      // Replace placeholder with actual file path
      const command = validationCommand.replace("${file}", filePath);

      const { stdout, stderr } = await execAsync(command);

      // Parse output for validation results
      // This is a simple implementation - could be more sophisticated
      if (stderr) {
        warnings.push({
          code: "CUSTOM_VALIDATION_WARNING",
          message: `Custom validation warning: ${stderr}`,
          field: "custom",
        });
      }
    } catch (error) {
      errors.push({
        code: "CUSTOM_VALIDATION_ERROR",
        message: `Custom validation failed: ${error.message}`,
        field: "custom",
      });
    }

    return { valid: errors.length === 0, errors, warnings };
  }

  /**
   * Check for suspicious file characteristics
   */
  async checkSuspiciousCharacteristics(
    filePath: string,
    stats: any,
  ): Promise<ValidationWarning[]> {
    const warnings: ValidationWarning[] = [];

    // Check for empty files
    if (stats.size === 0) {
      warnings.push({
        code: "EMPTY_FILE",
        message: "File is empty",
        field: "size",
      });
    }

    // Check for unusually large files
    if (stats.size > 100 * 1024 * 1024) {
      // 100MB
      warnings.push({
        code: "LARGE_FILE",
        message: `File is unusually large: ${this.formatBytes(stats.size)}`,
        field: "size",
      });
    }

    // Check file permissions
    try {
      await fs.access(filePath, fs.constants.R_OK);
    } catch {
      warnings.push({
        code: "UNREADABLE_FILE",
        message: "File is not readable",
        field: "permissions",
      });
    }

    return warnings;
  }

  /**
   * Generate file metadata
   */
  async generateMetadata(
    filePath: string,
    output: FileOutput,
  ): Promise<FileMetadata> {
    const stats = await fs.stat(filePath);
    const checksum = this.config.includeChecksums
      ? await this.calculateChecksum(filePath)
      : undefined;

    return {
      name: output.name,
      path: filePath,
      category: output.category,
      size: stats.size,
      checksum,
      created: stats.birthtime.toISOString(),
      modified: stats.mtime.toISOString(),
      format: output.format || path.extname(filePath).replace(/^\./, ""),
      validation: await this.validateOutput(output, filePath),
      dependencies: [], // Would be populated by dependency tracker
      customFields: {},
    };
  }

  /**
   * Calculate file checksum
   */
  async calculateChecksum(
    filePath: string,
    algorithm: string = "sha256",
  ): Promise<string> {
    const crypto = await import("crypto");
    const content = await fs.readFile(filePath);
    return crypto.createHash(algorithm).update(content).digest("hex");
  }

  /**
   * Parse size string to bytes
   */
  private parseSize(sizeStr: string): number {
    const match = sizeStr.match(/^(\d+(?:\.\d+)?)\s*([KMGT]?)B?$/i);
    if (!match) {
      throw new Error(`Invalid size format: ${sizeStr}`);
    }

    const value = parseFloat(match[1]);
    const unit = match[2].toUpperCase();

    const multipliers: Record<string, number> = {
      "": 1,
      K: 1024,
      M: 1024 ** 2,
      G: 1024 ** 3,
      T: 1024 ** 4,
    };

    return Math.floor(value * (multipliers[unit] || 1));
  }

  /**
   * Format bytes to human-readable string
   */
  private formatBytes(bytes: number): string {
    const units = ["B", "KB", "MB", "GB", "TB"];
    let size = bytes;
    let unitIndex = 0;

    while (size >= 1024 && unitIndex < units.length - 1) {
      size /= 1024;
      unitIndex++;
    }

    return `${size.toFixed(2)} ${units[unitIndex]}`;
  }

  /**
   * Check if file exists
   */
  private async fileExists(filePath: string): Promise<boolean> {
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Initialize format validators
   */
  private initializeFormatValidators(): void {
    // JSON validator
    this.formatValidators.set("json", (content: string): ValidationResult => {
      const errors: ValidationError[] = [];
      const warnings: ValidationWarning[] = [];

      try {
        JSON.parse(content);
      } catch (error) {
        errors.push({
          code: "INVALID_JSON",
          message: `Invalid JSON: ${error.message}`,
          field: "content",
        });
      }

      return { valid: errors.length === 0, errors, warnings };
    });

    // Markdown validator
    this.formatValidators.set(
      "markdown",
      (content: string): ValidationResult => {
        const errors: ValidationError[] = [];
        const warnings: ValidationWarning[] = [];

        // Basic markdown validation
        const hasHeaders = /^#{1,6}\s/m.test(content);
        const hasContent = content.trim().length > 0;
        const hasMarkdownElements =
          hasHeaders ||
          /\*\*[^*]+\*\*/.test(content) ||
          /\*[^*]+\*/.test(content);

        if (!hasContent) {
          errors.push({
            code: "EMPTY_CONTENT",
            message: "Markdown file has no content",
            field: "content",
          });
        }

        if (!hasMarkdownElements) {
          warnings.push({
            code: "NO_MARKDOWN_ELEMENTS",
            message: "File contains no recognizable markdown elements",
            field: "content",
          });
        }

        return { valid: errors.length === 0, errors, warnings };
      },
    );

    // HTML validator
    this.formatValidators.set("html", (content: string): ValidationResult => {
      const errors: ValidationError[] = [];
      const warnings: ValidationWarning[] = [];

      const hasHtmlStructure =
        /<html|<HTML/.test(content) ||
        /<head|<HEAD/.test(content) ||
        /<body|<BODY/.test(content);

      if (!hasHtmlStructure) {
        warnings.push({
          code: "NO_HTML_STRUCTURE",
          message: "File does not contain recognizable HTML structure",
          field: "content",
        });
      }

      return { valid: errors.length === 0, errors, warnings };
    });

    // XML validator
    this.formatValidators.set("xml", (content: string): ValidationResult => {
      const errors: ValidationError[] = [];
      const warnings: ValidationWarning[] = [];

      try {
        // Basic XML structure check
        if (
          !content.trim().startsWith("<?xml") &&
          !content.trim().startsWith("<")
        ) {
          warnings.push({
            code: "NO_XML_DECLARATION",
            message: "File does not start with XML declaration or root element",
            field: "content",
          });
        }

        // More sophisticated XML validation would require xml2js or similar
      } catch (error) {
        errors.push({
          code: "XML_VALIDATION_ERROR",
          message: `XML validation error: ${error.message}`,
          field: "content",
        });
      }

      return { valid: errors.length === 0, errors, warnings };
    });

    // Text file validator
    this.formatValidators.set("txt", (content: string): ValidationResult => {
      const errors: ValidationError[] = [];
      const warnings: ValidationWarning[] = [];

      if (content.trim().length === 0) {
        warnings.push({
          code: "EMPTY_TEXT_FILE",
          message: "Text file is empty",
          field: "content",
        });
      }

      return { valid: errors.length === 0, errors, warnings };
    });

    // CSV validator
    this.formatValidators.set("csv", (content: string): ValidationResult => {
      const errors: ValidationError[] = [];
      const warnings: ValidationWarning[] = [];

      const lines = content.split("\n").filter((line) => line.trim());

      if (lines.length === 0) {
        errors.push({
          code: "EMPTY_CSV",
          message: "CSV file is empty",
          field: "content",
        });
      } else if (lines.length === 1) {
        warnings.push({
          code: "CSV_HEADER_ONLY",
          message: "CSV file contains only header row",
          field: "content",
        });
      }

      return { valid: errors.length === 0, errors, warnings };
    });
  }

  /**
   * Add custom format validator
   */
  addFormatValidator(
    format: string,
    validator: (content: string) => ValidationResult,
  ): void {
    this.formatValidators.set(format.toLowerCase(), validator);
  }

  /**
   * Remove format validator
   */
  removeFormatValidator(format: string): boolean {
    return this.formatValidators.delete(format.toLowerCase());
  }

  /**
   * Get all supported formats
   */
  getSupportedFormats(): string[] {
    return Array.from(this.formatValidators.keys());
  }
}
