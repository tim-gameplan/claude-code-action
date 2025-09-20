/**
 * Integration tests for YAML-driven file management system
 * Demonstrates the complete workflow file management lifecycle
 */

import { YAMLFileManager } from "../YAMLFileManager";
import {
  FileManagementConfig,
  ExecutionContext,
  WorkflowStep,
  FileOutput,
  FileInput,
} from "../types";
import fs from "fs/promises";
import path from "path";
import os from "os";

describe("YAML File Management Integration", () => {
  let fileManager: YAMLFileManager;
  let testDir: string;
  let context: ExecutionContext;

  beforeEach(async () => {
    // Create temporary test directory
    testDir = await fs.mkdtemp(path.join(os.tmpdir(), "yaml-file-mgmt-test-"));

    // Configure file manager
    const config: FileManagementConfig = {
      strategy: "structured",
      basePath: testDir,
      categories: {
        security_scans: {
          path: "scans/",
          retention: "7d",
          formats: ["json", "xml"],
          compression: true,
        },
        analysis: {
          path: "analysis/",
          retention: "30d",
          formats: ["markdown", "html"],
          backup: true,
        },
        logs: {
          path: "logs/",
          retention: "1d",
          formats: ["txt", "log"],
          cleanup: true,
        },
      },
      pathTemplates: {
        structured: "${basePath}/${category}/${workflowName}/${timestamp}",
        flat: "${basePath}",
      },
      cleanup: {
        autoCleanup: true,
        policies: [],
      },
      symlinks: {
        createLatest: true,
        createNamed: ["current"],
        cleanupBroken: true,
      },
      metadata: {
        generateManifest: true,
        includeChecksums: true,
        trackDependencies: true,
      },
    };

    fileManager = new YAMLFileManager(config);

    // Setup execution context
    context = {
      workflowName: "test-workflow",
      stepName: "test-step",
      executionId: "test-exec-123",
      timestamp: "2025-09-20T01-33-09",
      date: "2025-09-20",
      time: "01-33-09",
      env: "development",
      interactive: true,
      batch: false,
      outputDir: testDir,
      variables: {},
    };
  });

  afterEach(async () => {
    // Cleanup test directory
    await fs.rm(testDir, { recursive: true, force: true });
  });

  describe("Path Resolution", () => {
    it("should resolve structured paths correctly", () => {
      const output: FileOutput = {
        name: "test-results.json",
        category: "security_scans",
        required: true,
        format: "json",
      };

      const resolvedPath = fileManager.resolvePath(output, context);
      const expectedPath = path.join(
        testDir,
        "scans",
        "test-workflow",
        "2025-09-20T01-33-09",
        "test-results.json",
      );

      expect(resolvedPath).toBe(expectedPath);
    });

    it("should generate correct environment variables", () => {
      const step: WorkflowStep = {
        name: "security-scan",
        type: "shell",
        fileOutputs: [
          {
            name: "vulnerability-report.json",
            category: "security_scans",
            required: true,
            format: "json",
          },
          {
            name: "analysis-report.md",
            category: "analysis",
            required: true,
            format: "markdown",
          },
        ],
      };

      const vars = fileManager.generateFileVars(step, context);

      expect(vars["WF_OUTPUT_VULNERABILITY_REPORT_JSON"]).toContain(
        "vulnerability-report.json",
      );
      expect(vars["WF_OUTPUT_ANALYSIS_REPORT_MD"]).toContain(
        "analysis-report.md",
      );
      expect(vars["WF_CATEGORY_SECURITY_SCANS"]).toContain("scans");
      expect(vars["WF_CATEGORY_ANALYSIS"]).toContain("analysis");
    });
  });

  describe("File Operations", () => {
    it("should create directories and write files", async () => {
      const output: FileOutput = {
        name: "test-file.json",
        category: "security_scans",
        required: true,
        format: "json",
      };

      const filePath = fileManager.resolvePath(output, context);
      const content = JSON.stringify({ test: "data" });

      await fileManager.writeFile(filePath, content);

      // Verify file exists and content is correct
      const writtenContent = await fs.readFile(filePath, "utf8");
      expect(JSON.parse(writtenContent)).toEqual({ test: "data" });

      // Verify directory structure
      expect(await fs.stat(path.dirname(filePath))).toBeTruthy();
    });

    it("should validate file outputs", async () => {
      const output: FileOutput = {
        name: "test.json",
        category: "security_scans",
        required: true,
        format: "json",
        validation: {
          minSize: 10,
          maxSize: "1MB",
          formatCheck: true,
        },
      };

      const filePath = fileManager.resolvePath(output, context);
      await fileManager.writeFile(filePath, JSON.stringify({ valid: true }));

      const validation = await fileManager.validateOutput(output, filePath);
      expect(validation.valid).toBe(true);
      expect(validation.errors).toHaveLength(0);
    });

    it("should handle invalid JSON files", async () => {
      const output: FileOutput = {
        name: "invalid.json",
        category: "security_scans",
        required: true,
        format: "json",
        validation: {
          formatCheck: true,
        },
      };

      const filePath = fileManager.resolvePath(output, context);
      await fileManager.writeFile(filePath, "{ invalid json }");

      const validation = await fileManager.validateOutput(output, filePath);
      expect(validation.valid).toBe(false);
      expect(validation.errors.some((e) => e.code === "INVALID_JSON")).toBe(
        true,
      );
    });
  });

  describe("Step Processing", () => {
    it("should process step with multiple outputs", async () => {
      const step: WorkflowStep = {
        name: "multi-output-step",
        type: "shell",
        fileOutputs: [
          {
            name: "scan-results.json",
            category: "security_scans",
            required: true,
            format: "json",
          },
          {
            name: "analysis.md",
            category: "analysis",
            required: true,
            format: "markdown",
          },
          {
            name: "execution.log",
            category: "logs",
            required: false,
            format: "txt",
          },
        ],
      };

      // Create test files
      for (const output of step.fileOutputs!) {
        const filePath = fileManager.resolvePath(output, context);
        let content = "";

        switch (output.format) {
          case "json":
            content = JSON.stringify({ results: ["test"] });
            break;
          case "markdown":
            content = "# Test Analysis\n\nThis is a test analysis.";
            break;
          case "txt":
            content = "Execution log: Step completed successfully";
            break;
        }

        await fileManager.writeFile(filePath, content);
      }

      const result = await fileManager.processStepOutputs(step, context);

      expect(result.summary.total).toBe(3);
      expect(result.summary.succeeded).toBe(3);
      expect(result.summary.failed).toBe(0);
    });

    it("should validate step inputs", async () => {
      // First, create a previous step output
      const previousOutput: FileOutput = {
        name: "previous-result.json",
        category: "security_scans",
        required: true,
        format: "json",
      };

      const previousContext = { ...context, stepName: "previous-step" };
      const previousFilePath = fileManager.resolvePath(
        previousOutput,
        previousContext,
      );
      await fileManager.writeFile(
        previousFilePath,
        JSON.stringify({ data: "test" }),
      );

      // Now test step that depends on it
      const step: WorkflowStep = {
        name: "dependent-step",
        type: "claude",
        fileInputs: [
          {
            step: "previous-step",
            file: "previous-result.json",
            variable: "INPUT_DATA",
            required: true,
          },
        ],
      };

      const validation = await fileManager.validateStepInputs(step, context);
      expect(validation.valid).toBe(true);
    });
  });

  describe("Workflow Integration", () => {
    it("should demonstrate complete workflow lifecycle", async () => {
      // Step 1: Security scan
      const scanStep: WorkflowStep = {
        name: "security-scan",
        type: "shell",
        fileOutputs: [
          {
            name: "vulnerabilities.json",
            category: "security_scans",
            required: true,
            format: "json",
          },
          {
            name: "scan.log",
            category: "logs",
            required: false,
            format: "txt",
          },
        ],
      };

      // Generate environment variables for scan step
      const scanVars = fileManager.generateFileVars(scanStep, context);
      expect(scanVars["WF_OUTPUT_VULNERABILITIES_JSON"]).toBeDefined();

      // Simulate scan execution
      const vulnData = {
        vulnerabilities: [
          {
            id: "CVE-2023-1234",
            severity: "HIGH",
            description: "Test vulnerability",
          },
        ],
      };
      await fileManager.writeFile(
        scanVars["WF_OUTPUT_VULNERABILITIES_JSON"],
        JSON.stringify(vulnData),
      );
      await fileManager.writeFile(
        scanVars["WF_OUTPUT_SCAN_LOG"],
        "Scan completed successfully",
      );

      // Process scan outputs
      const scanResult = await fileManager.processStepOutputs(
        scanStep,
        context,
      );
      expect(scanResult.summary.succeeded).toBe(2);

      // Step 2: Analysis step that depends on scan results
      const analysisStep: WorkflowStep = {
        name: "ai-analysis",
        type: "claude",
        fileInputs: [
          {
            step: "security-scan",
            file: "vulnerabilities.json",
            variable: "VULN_DATA",
            required: true,
          },
        ],
        fileOutputs: [
          {
            name: "security-analysis.md",
            category: "analysis",
            required: true,
            format: "markdown",
          },
        ],
      };

      // Validate analysis step inputs
      const inputValidation = await fileManager.validateStepInputs(
        analysisStep,
        context,
      );
      expect(inputValidation.valid).toBe(true);

      // Generate variables for analysis step
      const analysisVars = fileManager.generateFileVars(analysisStep, context);
      expect(analysisVars["VULN_DATA"]).toBe(
        scanVars["WF_OUTPUT_VULNERABILITIES_JSON"],
      );

      // Simulate analysis execution
      const analysisContent = `# Security Analysis Report

## Vulnerabilities Found
- CVE-2023-1234: HIGH severity vulnerability detected

## Recommendations
- Update affected packages immediately
`;
      await fileManager.writeFile(
        analysisVars["WF_OUTPUT_SECURITY_ANALYSIS_MD"],
        analysisContent,
      );

      // Process analysis outputs
      const analysisResult = await fileManager.processStepOutputs(
        analysisStep,
        context,
      );
      expect(analysisResult.summary.succeeded).toBe(1);

      // Verify all files exist in correct locations
      const expectedFiles = [
        scanVars["WF_OUTPUT_VULNERABILITIES_JSON"],
        scanVars["WF_OUTPUT_SCAN_LOG"],
        analysisVars["WF_OUTPUT_SECURITY_ANALYSIS_MD"],
      ];

      for (const file of expectedFiles) {
        expect(await fs.stat(file)).toBeTruthy();
      }
    });
  });

  describe("Error Handling", () => {
    it("should handle missing required files", async () => {
      const output: FileOutput = {
        name: "missing-file.json",
        category: "security_scans",
        required: true,
        format: "json",
      };

      const filePath = fileManager.resolvePath(output, context);
      // Don't create the file

      const validation = await fileManager.validateOutput(output, filePath);
      expect(validation.valid).toBe(false);
      expect(validation.errors.some((e) => e.code === "FILE_NOT_FOUND")).toBe(
        true,
      );
    });

    it("should handle invalid categories", () => {
      const output: FileOutput = {
        name: "test.json",
        category: "nonexistent_category",
        required: true,
        format: "json",
      };

      expect(() => {
        fileManager.resolvePath(output, context);
      }).toThrow("Unknown category: nonexistent_category");
    });
  });
});

// Helper function to create test data
function createTestWorkflowDefinition() {
  return {
    name: "Test Security Workflow",
    description: "Integration test workflow",
    version: "1.0",
    fileManagement: {
      strategy: "structured" as const,
      basePath: "${OUTPUT_DIR}",
      categories: {
        scans: {
          path: "scans/",
          retention: "7d",
          formats: ["json"],
          compression: true,
        },
        analysis: {
          path: "analysis/",
          retention: "30d",
          formats: ["markdown"],
          backup: true,
        },
      },
    },
    steps: [
      {
        name: "security-scan",
        type: "shell" as const,
        fileOutputs: [
          {
            name: "results.json",
            category: "scans",
            required: true,
            format: "json",
          },
        ],
      },
    ],
  };
}
