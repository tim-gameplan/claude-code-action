#!/usr/bin/env bun

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";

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

interface SonarQubeMetrics {
  component: {
    id: string;
    key: string;
    name: string;
    qualifier: string;
    measures: Array<{
      metric: string;
      value?: string;
      periods?: Array<{
        index: number;
        value: string;
      }>;
    }>;
  };
}

class SonarQubeServer {
  private server: Server;
  private config: SonarQubeConfig;

  constructor() {
    this.config = {
      host: process.env.SONARQUBE_HOST || "https://sonarcloud.io",
      token: process.env.SONARQUBE_TOKEN || "",
      projectKey: process.env.SONARQUBE_PROJECT_KEY,
      organization: process.env.SONARQUBE_ORGANIZATION,
    };

    this.server = new Server(
      {
        name: "sonarqube-mcp-server",
        version: "0.1.0",
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.setupToolHandlers();
    this.setupErrorHandling();
  }

  private setupErrorHandling(): void {
    this.server.onerror = (error) => {
      console.error("[MCP Error]", error);
    };

    process.on("SIGINT", async () => {
      await this.server.close();
      process.exit(0);
    });
  }

  private setupToolHandlers(): void {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: [
          {
            name: "sonarqube_get_issues",
            description: "Retrieve issues and code quality problems from SonarQube analysis",
            inputSchema: {
              type: "object",
              properties: {
                project_key: {
                  type: "string",
                  description: "SonarQube project key (optional if set in environment)",
                },
                component: {
                  type: "string",
                  description: "Specific component/file to analyze (optional)",
                },
                severities: {
                  type: "array",
                  items: { type: "string" },
                  description: "Filter by severity levels (INFO, MINOR, MAJOR, CRITICAL, BLOCKER)",
                },
                types: {
                  type: "array",
                  items: { type: "string" },
                  description: "Filter by issue types (CODE_SMELL, BUG, VULNERABILITY, SECURITY_HOTSPOT)",
                },
                resolved: {
                  type: "boolean",
                  description: "Include resolved issues (default: false)",
                },
                limit: {
                  type: "number",
                  description: "Maximum number of issues to return (default: 500)",
                },
              },
            },
          },
          {
            name: "sonarqube_get_metrics",
            description: "Retrieve code quality metrics and technical debt measurements",
            inputSchema: {
              type: "object",
              properties: {
                project_key: {
                  type: "string",
                  description: "SonarQube project key (optional if set in environment)",
                },
                metrics: {
                  type: "array",
                  items: { type: "string" },
                  description: "Specific metrics to retrieve (e.g., technical_debt, complexity, coverage)",
                },
              },
            },
          },
          {
            name: "sonarqube_get_quality_gate",
            description: "Get quality gate status and conditions for the project",
            inputSchema: {
              type: "object",
              properties: {
                project_key: {
                  type: "string",
                  description: "SonarQube project key (optional if set in environment)",
                },
              },
            },
          },
          {
            name: "sonarqube_get_hotspots",
            description: "Retrieve security hotspots requiring review",
            inputSchema: {
              type: "object",
              properties: {
                project_key: {
                  type: "string",
                  description: "SonarQube project key (optional if set in environment)",
                },
                status: {
                  type: "string",
                  description: "Filter by status (TO_REVIEW, ACKNOWLEDGED, FIXED, SAFE)",
                },
                limit: {
                  type: "number",
                  description: "Maximum number of hotspots to return (default: 100)",
                },
              },
            },
          },
          {
            name: "sonarqube_analyze_technical_debt",
            description: "Comprehensive technical debt analysis with business impact assessment",
            inputSchema: {
              type: "object",
              properties: {
                project_key: {
                  type: "string",
                  description: "SonarQube project key (optional if set in environment)",
                },
                include_remediation: {
                  type: "boolean",
                  description: "Include remediation effort estimates (default: true)",
                },
              },
            },
          },
        ],
      };
    });

    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        switch (name) {
          case "sonarqube_get_issues":
            return await this.getIssues(args);
          case "sonarqube_get_metrics":
            return await this.getMetrics(args);
          case "sonarqube_get_quality_gate":
            return await this.getQualityGate(args);
          case "sonarqube_get_hotspots":
            return await this.getHotspots(args);
          case "sonarqube_analyze_technical_debt":
            return await this.analyzeTechnicalDebt(args);
          default:
            throw new McpError(
              ErrorCode.MethodNotFound,
              `Unknown tool: ${name}`
            );
        }
      } catch (error) {
        if (error instanceof McpError) {
          throw error;
        }
        throw new McpError(
          ErrorCode.InternalError,
          `Tool execution failed: ${error}`
        );
      }
    });
  }

  private async makeRequest(endpoint: string, params: Record<string, any> = {}): Promise<any> {
    if (!this.config.token) {
      throw new McpError(
        ErrorCode.InvalidRequest,
        "SonarQube token is required. Set SONARQUBE_TOKEN environment variable."
      );
    }

    const url = new URL(`${this.config.host}/api/${endpoint}`);

    // Add organization for SonarCloud
    if (this.config.organization && this.config.host.includes("sonarcloud.io")) {
      params.organization = this.config.organization;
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
        "Authorization": `Bearer ${this.config.token}`,
        "Accept": "application/json",
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new McpError(
        ErrorCode.InternalError,
        `SonarQube API error (${response.status}): ${errorText}`
      );
    }

    return await response.json();
  }

  private getProjectKey(args: any): string {
    return args.project_key || this.config.projectKey || "";
  }

  private async getIssues(args: any) {
    const projectKey = this.getProjectKey(args);
    if (!projectKey) {
      throw new McpError(
        ErrorCode.InvalidRequest,
        "Project key is required. Provide it as argument or set SONARQUBE_PROJECT_KEY environment variable."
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

    const data = await this.makeRequest("issues/search", params);

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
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
          }, null, 2),
        },
      ],
    };
  }

  private async getMetrics(args: any) {
    const projectKey = this.getProjectKey(args);
    if (!projectKey) {
      throw new McpError(
        ErrorCode.InvalidRequest,
        "Project key is required. Provide it as argument or set SONARQUBE_PROJECT_KEY environment variable."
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

    const data = await this.makeRequest("measures/component", params);

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            component: data.component,
            metrics: data.component.measures.reduce((acc: any, measure: any) => {
              acc[measure.metric] = {
                value: measure.value,
                periods: measure.periods,
              };
              return acc;
            }, {}),
          }, null, 2),
        },
      ],
    };
  }

  private async getQualityGate(args: any) {
    const projectKey = this.getProjectKey(args);
    if (!projectKey) {
      throw new McpError(
        ErrorCode.InvalidRequest,
        "Project key is required. Provide it as argument or set SONARQUBE_PROJECT_KEY environment variable."
      );
    }

    const data = await this.makeRequest("qualitygates/project_status", {
      projectKey,
    });

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            status: data.projectStatus.status,
            conditions: data.projectStatus.conditions,
            periods: data.projectStatus.periods,
          }, null, 2),
        },
      ],
    };
  }

  private async getHotspots(args: any) {
    const projectKey = this.getProjectKey(args);
    if (!projectKey) {
      throw new McpError(
        ErrorCode.InvalidRequest,
        "Project key is required. Provide it as argument or set SONARQUBE_PROJECT_KEY environment variable."
      );
    }

    const params: any = {
      projectKey,
      ps: args.limit || 100,
    };

    if (args.status) {
      params.status = args.status;
    }

    const data = await this.makeRequest("hotspots/search", params);

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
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
          }, null, 2),
        },
      ],
    };
  }

  private async analyzeTechnicalDebt(args: any) {
    const projectKey = this.getProjectKey(args);
    if (!projectKey) {
      throw new McpError(
        ErrorCode.InvalidRequest,
        "Project key is required. Provide it as argument or set SONARQUBE_PROJECT_KEY environment variable."
      );
    }

    // Get comprehensive metrics for technical debt analysis
    const metricsData = await this.makeRequest("measures/component", {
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
    const issuesData = await this.makeRequest("issues/search", {
      componentKeys: projectKey,
      types: "CODE_SMELL,BUG,VULNERABILITY",
      resolved: false,
      ps: 500,
    });

    // Get quality gate status
    const qualityGateData = await this.makeRequest("qualitygates/project_status", {
      projectKey,
    });

    const analysis = {
      project: {
        key: projectKey,
        analysisDate: new Date().toISOString(),
      },
      metrics: metricsData.component.measures,
      technicalDebt: {
        totalDebt: metricsData.component.measures.find((m: any) => m.metric === "technical_debt")?.value || "0",
        debtRatio: metricsData.component.measures.find((m: any) => m.metric === "sqale_rating")?.value || "A",
        maintainabilityRating: metricsData.component.measures.find((m: any) => m.metric === "maintainability_rating")?.value || "A",
      },
      issues: {
        total: issuesData.total,
        codeSmells: issuesData.issues.filter((i: any) => i.type === "CODE_SMELL").length,
        bugs: issuesData.issues.filter((i: any) => i.type === "BUG").length,
        vulnerabilities: issuesData.issues.filter((i: any) => i.type === "VULNERABILITY").length,
        bySeverity: issuesData.issues.reduce((acc: any, issue: any) => {
          acc[issue.severity] = (acc[issue.severity] || 0) + 1;
          return acc;
        }, {}),
      },
      qualityGate: qualityGateData.projectStatus,
      recommendations: this.generateRecommendations(metricsData.component.measures, issuesData.issues),
    };

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(analysis, null, 2),
        },
      ],
    };
  }

  private generateRecommendations(metrics: any[], issues: any[]) {
    const recommendations = [];

    // Check technical debt ratio
    const debtRating = metrics.find(m => m.metric === "sqale_rating")?.value;
    if (debtRating && ["D", "E"].includes(debtRating)) {
      recommendations.push({
        priority: "HIGH",
        category: "Technical Debt",
        title: "High technical debt ratio detected",
        description: "Project has significant technical debt that may impact development velocity",
        action: "Prioritize refactoring efforts and code quality improvements",
      });
    }

    // Check code coverage
    const coverage = metrics.find(m => m.metric === "coverage")?.value;
    if (coverage && parseFloat(coverage) < 60) {
      recommendations.push({
        priority: "MEDIUM",
        category: "Testing",
        title: "Low test coverage",
        description: `Test coverage is ${coverage}%, below recommended 80%`,
        action: "Increase unit test coverage, especially for critical business logic",
      });
    }

    // Check duplicated code
    const duplication = metrics.find(m => m.metric === "duplicated_lines_density")?.value;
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
    const complexity = metrics.find(m => m.metric === "cognitive_complexity")?.value;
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
    const vulnerabilities = issues.filter(i => i.type === "VULNERABILITY").length;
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

  public async run(): Promise<void> {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error("SonarQube MCP server running on stdio");
  }
}

const server = new SonarQubeServer();
server.run().catch(console.error);