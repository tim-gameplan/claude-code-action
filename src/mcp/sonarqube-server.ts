#!/usr/bin/env node
// SonarQube MCP Server - Provides comprehensive SonarQube integration for technical debt analysis

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

interface SonarQubeConfig {
  host: string;
  token: string;
  projectKey?: string;
  organization?: string;
}

interface SonarQubeIssue {
  key: string;
  rule: string;
  severity: string;
  component: string;
  project: string;
  line?: number;
  hash: string;
  textRange?: {
    startLine: number;
    endLine: number;
    startOffset: number;
    endOffset: number;
  };
  flows: any[];
  status: string;
  message: string;
  effort?: string;
  debt?: string;
  author: string;
  tags: string[];
  creationDate: string;
  updateDate: string;
  type: string;
}

// Configuration from environment variables
const config: SonarQubeConfig = {
  host: process.env.SONARQUBE_HOST || "https://sonarcloud.io",
  token: process.env.SONARQUBE_TOKEN || "",
  projectKey: process.env.SONARQUBE_PROJECT_KEY,
  organization: process.env.SONARQUBE_ORGANIZATION,
};

// Create MCP server instance
const server = new McpServer({
  name: "SonarQube MCP Server",
  version: "1.0.0",
});

// Helper function to make SonarQube API requests
async function makeRequest(
  endpoint: string,
  params: Record<string, any> = {},
): Promise<any> {
  if (!config.token) {
    throw new Error(
      "SonarQube token is required. Set SONARQUBE_TOKEN environment variable.",
    );
  }

  const url = new URL(`${config.host}/api/${endpoint}`);

  // Add organization for SonarCloud
  if (config.organization && config.host.includes("sonarcloud.io")) {
    params.organization = config.organization;
  }

  // Add query parameters
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      if (Array.isArray(value)) {
        url.searchParams.append(key, value.join(","));
      } else {
        url.searchParams.append(key, value.toString());
      }
    }
  });

  const response = await fetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${config.token}`,
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`SonarQube API error (${response.status}): ${errorText}`);
  }

  return await response.json();
}

// Helper function to get project key
function getProjectKey(args: any): string {
  return args.project_key || config.projectKey || "";
}

// Tool: Get SonarQube issues
server.tool(
  "sonarqube_get_issues",
  "Retrieve issues and code quality problems from SonarQube analysis. Example: sonarqube_get_issues({project_key: 'my-project', severities: ['MAJOR', 'CRITICAL'], limit: 100})",
  {
    project_key: z
      .string()
      .optional()
      .describe("SonarQube project key (optional if set in environment)"),
    component: z
      .string()
      .optional()
      .describe("Specific component/file to analyze (optional)"),
    severities: z
      .array(z.string())
      .optional()
      .describe(
        "Filter by severity levels (INFO, MINOR, MAJOR, CRITICAL, BLOCKER)",
      ),
    types: z
      .array(z.string())
      .optional()
      .describe(
        "Filter by issue types (CODE_SMELL, BUG, VULNERABILITY, SECURITY_HOTSPOT)",
      ),
    resolved: z
      .boolean()
      .optional()
      .describe("Include resolved issues (default: false)"),
    limit: z
      .number()
      .optional()
      .describe("Maximum number of issues to return (default: 500)"),
  },
  async (args) => {
    try {
      const projectKey = getProjectKey(args);
      if (!projectKey) {
        throw new Error(
          "Project key is required. Provide it as argument or set SONARQUBE_PROJECT_KEY environment variable.",
        );
      }

      const params: any = {
        componentKeys: projectKey,
        resolved: args.resolved || false,
        ps: args.limit || 500, // page size
      };

      if (args.component) {
        params.componentKeys = args.component;
      }

      if (args.severities?.length) {
        params.severities = args.severities;
      }

      if (args.types?.length) {
        params.types = args.types;
      }

      const data = await makeRequest("issues/search", params);

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                total: data.total,
                pages: data.paging,
                issues: data.issues.map((issue: SonarQubeIssue) => ({
                  key: issue.key,
                  rule: issue.rule,
                  severity: issue.severity,
                  type: issue.type,
                  component: issue.component,
                  line: issue.line,
                  message: issue.message,
                  status: issue.status,
                  effort: issue.effort,
                  debt: issue.debt,
                  tags: issue.tags,
                  creationDate: issue.creationDate,
                  updateDate: issue.updateDate,
                })),
              },
              null,
              2,
            ),
          },
        ],
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      return {
        content: [
          {
            type: "text",
            text: `Error retrieving SonarQube issues: ${errorMessage}`,
          },
        ],
        isError: true,
      };
    }
  },
);

// Tool: Get SonarQube metrics
server.tool(
  "sonarqube_get_metrics",
  "Retrieve code quality metrics and technical debt measurements. Example: sonarqube_get_metrics({project_key: 'my-project', metrics: ['technical_debt', 'complexity', 'coverage']})",
  {
    project_key: z
      .string()
      .optional()
      .describe("SonarQube project key (optional if set in environment)"),
    metrics: z
      .array(z.string())
      .optional()
      .describe(
        "Specific metrics to retrieve (e.g., technical_debt, complexity, coverage)",
      ),
  },
  async (args) => {
    try {
      const projectKey = getProjectKey(args);
      if (!projectKey) {
        throw new Error(
          "Project key is required. Provide it as argument or set SONARQUBE_PROJECT_KEY environment variable.",
        );
      }

      const defaultMetrics = [
        "ncloc",
        "complexity",
        "cognitive_complexity",
        "technical_debt",
        "sqale_index",
        "sqale_rating",
        "reliability_rating",
        "security_rating",
        "maintainability_rating",
        "coverage",
        "duplicated_lines_density",
        "bugs",
        "vulnerabilities",
        "code_smells",
        "security_hotspots",
      ];

      const metrics = args.metrics?.length ? args.metrics : defaultMetrics;

      const params = {
        component: projectKey,
        metricKeys: metrics,
      };

      const data = await makeRequest("measures/component", params);

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                component: data.component,
                metrics: data.component.measures.reduce(
                  (acc: any, measure: any) => {
                    acc[measure.metric] = {
                      value: measure.value,
                      periods: measure.periods,
                    };
                    return acc;
                  },
                  {},
                ),
              },
              null,
              2,
            ),
          },
        ],
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      return {
        content: [
          {
            type: "text",
            text: `Error retrieving SonarQube metrics: ${errorMessage}`,
          },
        ],
        isError: true,
      };
    }
  },
);

// Tool: Get quality gate status
server.tool(
  "sonarqube_get_quality_gate",
  "Get quality gate status and conditions for the project. Example: sonarqube_get_quality_gate({project_key: 'my-project'})",
  {
    project_key: z
      .string()
      .optional()
      .describe("SonarQube project key (optional if set in environment)"),
  },
  async (args) => {
    try {
      const projectKey = getProjectKey(args);
      if (!projectKey) {
        throw new Error(
          "Project key is required. Provide it as argument or set SONARQUBE_PROJECT_KEY environment variable.",
        );
      }

      const data = await makeRequest("qualitygates/project_status", {
        projectKey,
      });

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                status: data.projectStatus.status,
                conditions: data.projectStatus.conditions,
                periods: data.projectStatus.periods,
              },
              null,
              2,
            ),
          },
        ],
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      return {
        content: [
          {
            type: "text",
            text: `Error retrieving quality gate status: ${errorMessage}`,
          },
        ],
        isError: true,
      };
    }
  },
);

// Tool: Get security hotspots
server.tool(
  "sonarqube_get_hotspots",
  "Retrieve security hotspots requiring review. Example: sonarqube_get_hotspots({project_key: 'my-project', status: 'TO_REVIEW', limit: 50})",
  {
    project_key: z
      .string()
      .optional()
      .describe("SonarQube project key (optional if set in environment)"),
    status: z
      .string()
      .optional()
      .describe("Filter by status (TO_REVIEW, ACKNOWLEDGED, FIXED, SAFE)"),
    limit: z
      .number()
      .optional()
      .describe("Maximum number of hotspots to return (default: 100)"),
  },
  async (args) => {
    try {
      const projectKey = getProjectKey(args);
      if (!projectKey) {
        throw new Error(
          "Project key is required. Provide it as argument or set SONARQUBE_PROJECT_KEY environment variable.",
        );
      }

      const params: any = {
        projectKey,
        ps: args.limit || 100,
      };

      if (args.status) {
        params.status = args.status;
      }

      const data = await makeRequest("hotspots/search", params);

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                total: data.paging.total,
                hotspots: data.hotspots.map((hotspot: any) => ({
                  key: hotspot.key,
                  component: hotspot.component,
                  project: hotspot.project,
                  rule: hotspot.rule,
                  status: hotspot.status,
                  line: hotspot.line,
                  message: hotspot.message,
                  assignee: hotspot.assignee,
                  author: hotspot.author,
                  creationDate: hotspot.creationDate,
                  updateDate: hotspot.updateDate,
                })),
              },
              null,
              2,
            ),
          },
        ],
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      return {
        content: [
          {
            type: "text",
            text: `Error retrieving security hotspots: ${errorMessage}`,
          },
        ],
        isError: true,
      };
    }
  },
);

// Tool: Comprehensive technical debt analysis
server.tool(
  "sonarqube_analyze_technical_debt",
  "Comprehensive technical debt analysis with business impact assessment. Example: sonarqube_analyze_technical_debt({project_key: 'my-project', include_remediation: true})",
  {
    project_key: z
      .string()
      .optional()
      .describe("SonarQube project key (optional if set in environment)"),
    include_remediation: z
      .boolean()
      .optional()
      .describe("Include remediation effort estimates (default: true)"),
  },
  async (args) => {
    try {
      const projectKey = getProjectKey(args);
      if (!projectKey) {
        throw new Error(
          "Project key is required. Provide it as argument or set SONARQUBE_PROJECT_KEY environment variable.",
        );
      }

      // Get comprehensive metrics for technical debt analysis
      const metricsData = await makeRequest("measures/component", {
        component: projectKey,
        metricKeys: [
          "ncloc",
          "technical_debt",
          "sqale_index",
          "sqale_rating",
          "complexity",
          "cognitive_complexity",
          "duplicated_lines_density",
          "code_smells",
          "bugs",
          "vulnerabilities",
          "coverage",
          "reliability_rating",
          "security_rating",
          "maintainability_rating",
        ],
      });

      // Get issues for detailed analysis
      const issuesData = await makeRequest("issues/search", {
        componentKeys: projectKey,
        types: "CODE_SMELL,BUG,VULNERABILITY",
        resolved: false,
        ps: 500,
      });

      // Get quality gate status
      const qualityGateData = await makeRequest("qualitygates/project_status", {
        projectKey,
      });

      // Generate recommendations
      const recommendations = generateRecommendations(
        metricsData.component.measures,
        issuesData.issues,
      );

      const analysis = {
        project: {
          key: projectKey,
          analysisDate: new Date().toISOString(),
        },
        metrics: metricsData.component.measures,
        technicalDebt: {
          totalDebt:
            metricsData.component.measures.find(
              (m: any) => m.metric === "technical_debt",
            )?.value || "0",
          debtRatio:
            metricsData.component.measures.find(
              (m: any) => m.metric === "sqale_rating",
            )?.value || "A",
          maintainabilityRating:
            metricsData.component.measures.find(
              (m: any) => m.metric === "maintainability_rating",
            )?.value || "A",
        },
        issues: {
          total: issuesData.total,
          codeSmells: issuesData.issues.filter(
            (i: any) => i.type === "CODE_SMELL",
          ).length,
          bugs: issuesData.issues.filter((i: any) => i.type === "BUG").length,
          vulnerabilities: issuesData.issues.filter(
            (i: any) => i.type === "VULNERABILITY",
          ).length,
          bySeverity: issuesData.issues.reduce((acc: any, issue: any) => {
            acc[issue.severity] = (acc[issue.severity] || 0) + 1;
            return acc;
          }, {}),
        },
        qualityGate: qualityGateData.projectStatus,
        recommendations: recommendations,
      };

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(analysis, null, 2),
          },
        ],
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      return {
        content: [
          {
            type: "text",
            text: `Error analyzing technical debt: ${errorMessage}`,
          },
        ],
        isError: true,
      };
    }
  },
);

// Helper function to generate recommendations
function generateRecommendations(metrics: any[], issues: any[]) {
  const recommendations = [];

  // Check technical debt ratio
  const debtRating = metrics.find((m) => m.metric === "sqale_rating")?.value;
  if (debtRating && ["D", "E"].includes(debtRating)) {
    recommendations.push({
      priority: "HIGH",
      category: "Technical Debt",
      title: "High technical debt ratio detected",
      description:
        "Project has significant technical debt that may impact development velocity",
      action: "Prioritize refactoring efforts and code quality improvements",
    });
  }

  // Check code coverage
  const coverage = metrics.find((m) => m.metric === "coverage")?.value;
  if (coverage && parseFloat(coverage) < 60) {
    recommendations.push({
      priority: "MEDIUM",
      category: "Testing",
      title: "Low test coverage",
      description: `Test coverage is ${coverage}%, below recommended 80%`,
      action:
        "Increase unit test coverage, especially for critical business logic",
    });
  }

  // Check duplicated code
  const duplication = metrics.find(
    (m) => m.metric === "duplicated_lines_density",
  )?.value;
  if (duplication && parseFloat(duplication) > 10) {
    recommendations.push({
      priority: "MEDIUM",
      category: "Code Quality",
      title: "High code duplication",
      description: `${duplication}% of code is duplicated`,
      action: "Refactor duplicated code into reusable components or functions",
    });
  }

  // Check complexity
  const complexity = metrics.find(
    (m) => m.metric === "cognitive_complexity",
  )?.value;
  if (complexity && parseFloat(complexity) > 15) {
    recommendations.push({
      priority: "MEDIUM",
      category: "Code Quality",
      title: "High cognitive complexity",
      description: "Code complexity may impact maintainability",
      action: "Simplify complex functions and improve code readability",
    });
  }

  // Check security issues
  const vulnerabilities = issues.filter(
    (i) => i.type === "VULNERABILITY",
  ).length;
  if (vulnerabilities > 0) {
    recommendations.push({
      priority: "HIGH",
      category: "Security",
      title: `${vulnerabilities} security vulnerabilities found`,
      description: "Security vulnerabilities require immediate attention",
      action: "Review and fix all security vulnerabilities as priority",
    });
  }

  return recommendations;
}

// Start the server
async function runServer() {
  const transport = new StdioServerTransport();
  await server.connect(transport);

  // Graceful shutdown handling
  const cleanup = () => {
    server.close();
    process.exit(0);
  };

  process.on("SIGINT", cleanup);
  process.on("SIGTERM", cleanup);
  process.on("exit", () => {
    server.close();
  });
}

// Run the server
runServer().catch((error) => {
  console.error("Failed to start SonarQube MCP server:", error);
  process.exit(1);
});
