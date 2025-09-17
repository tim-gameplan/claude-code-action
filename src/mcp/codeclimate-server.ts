#!/usr/bin/env bun

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";

interface CodeClimateConfig {
  apiToken: string;
  baseUrl: string;
}

interface CodeClimateRepository {
  id: string;
  type: string;
  attributes: {
    analysis_version: number;
    badge_token: string;
    branch: string;
    created_at: string;
    github_slug: string;
    human_name: string;
    last_activity_at: string;
    score: number;
    updated_at: string;
    vcs_host: string;
  };
}

interface CodeClimateSnapshot {
  id: string;
  type: string;
  attributes: {
    commit_sha: string;
    committed_at: string;
    created_at: string;
    lines_of_code: number;
    worker_version: number;
  };
  relationships: {
    repository: {
      data: {
        id: string;
        type: string;
      };
    };
  };
}

interface CodeClimateIssue {
  id: string;
  type: string;
  attributes: {
    categories: string[];
    check_name: string;
    constant_name?: string;
    description: string;
    engine_name: string;
    fingerprint: string;
    language: string;
    lines: {
      begin: number;
      end: number;
    };
    location: {
      path: string;
      lines: {
        begin: number;
        end: number;
      };
      positions: {
        begin: {
          line: number;
          column: number;
        };
        end: {
          line: number;
          column: number;
        };
      };
    };
    remediation_points: number;
    severity: string;
    status: string;
  };
}

class CodeClimateServer {
  private server: Server;
  private config: CodeClimateConfig;

  constructor() {
    this.config = {
      apiToken: process.env.CODECLIMATE_API_TOKEN || "",
      baseUrl: "https://api.codeclimate.com/v1",
    };

    this.server = new Server(
      {
        name: "codeclimate-mcp-server",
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
            name: "codeclimate_get_repositories",
            description: "List CodeClimate repositories for the authenticated user",
            inputSchema: {
              type: "object",
              properties: {
                github_slug: {
                  type: "string",
                  description: "Filter by GitHub repository slug (owner/repo)",
                },
                limit: {
                  type: "number",
                  description: "Maximum number of repositories to return (default: 50)",
                },
              },
            },
          },
          {
            name: "codeclimate_get_repository_metrics",
            description: "Get detailed metrics and maintainability score for a repository",
            inputSchema: {
              type: "object",
              properties: {
                repo_id: {
                  type: "string",
                  description: "CodeClimate repository ID",
                },
                github_slug: {
                  type: "string",
                  description: "GitHub repository slug (alternative to repo_id)",
                },
              },
              required: ["repo_id"],
            },
          },
          {
            name: "codeclimate_get_issues",
            description: "Retrieve code quality issues and technical debt items",
            inputSchema: {
              type: "object",
              properties: {
                repo_id: {
                  type: "string",
                  description: "CodeClimate repository ID",
                },
                categories: {
                  type: "array",
                  items: { type: "string" },
                  description: "Filter by issue categories (Complexity, Duplication, Style, etc.)",
                },
                engine_names: {
                  type: "array",
                  items: { type: "string" },
                  description: "Filter by analysis engines (eslint, rubocop, etc.)",
                },
                status: {
                  type: "string",
                  description: "Filter by status (open, confirmed, fixed, etc.)",
                },
                severity: {
                  type: "string",
                  description: "Filter by severity (info, minor, major, critical, blocker)",
                },
                limit: {
                  type: "number",
                  description: "Maximum number of issues to return (default: 100)",
                },
              },
              required: ["repo_id"],
            },
          },
          {
            name: "codeclimate_get_snapshots",
            description: "Get analysis snapshots and historical data",
            inputSchema: {
              type: "object",
              properties: {
                repo_id: {
                  type: "string",
                  description: "CodeClimate repository ID",
                },
                limit: {
                  type: "number",
                  description: "Maximum number of snapshots to return (default: 20)",
                },
              },
              required: ["repo_id"],
            },
          },
          {
            name: "codeclimate_analyze_technical_debt",
            description: "Comprehensive technical debt analysis with business impact assessment",
            inputSchema: {
              type: "object",
              properties: {
                repo_id: {
                  type: "string",
                  description: "CodeClimate repository ID",
                },
                github_slug: {
                  type: "string",
                  description: "GitHub repository slug (alternative to repo_id)",
                },
                include_trends: {
                  type: "boolean",
                  description: "Include historical trend analysis (default: true)",
                },
                include_recommendations: {
                  type: "boolean",
                  description: "Include actionable recommendations (default: true)",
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
          case "codeclimate_get_repositories":
            return await this.getRepositories(args);
          case "codeclimate_get_repository_metrics":
            return await this.getRepositoryMetrics(args);
          case "codeclimate_get_issues":
            return await this.getIssues(args);
          case "codeclimate_get_snapshots":
            return await this.getSnapshots(args);
          case "codeclimate_analyze_technical_debt":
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
    if (!this.config.apiToken) {
      throw new McpError(
        ErrorCode.InvalidRequest,
        "CodeClimate API token is required. Set CODECLIMATE_API_TOKEN environment variable."
      );
    }

    const url = new URL(`${this.config.baseUrl}/${endpoint}`);

    // Add query parameters
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        if (Array.isArray(value)) {
          value.forEach(v => url.searchParams.append(`${key}[]`, v.toString()));
        } else {
          url.searchParams.append(key, value.toString());
        }
      }
    });

    const response = await fetch(url.toString(), {
      headers: {
        "Authorization": `Token token=${this.config.apiToken}`,
        "Accept": "application/vnd.api+json",
        "Content-Type": "application/vnd.api+json",
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new McpError(
        ErrorCode.InternalError,
        `CodeClimate API error (${response.status}): ${errorText}`
      );
    }

    return await response.json();
  }

  private async getRepositories(args: any) {
    const params: any = {
      "page[size]": args.limit || 50,
    };

    if (args.github_slug) {
      params["filter[github_slug]"] = args.github_slug;
    }

    const data = await this.makeRequest("repos", params);

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            repositories: data.data.map((repo: CodeClimateRepository) => ({
              id: repo.id,
              github_slug: repo.attributes.github_slug,
              name: repo.attributes.human_name,
              score: repo.attributes.score,
              branch: repo.attributes.branch,
              last_activity: repo.attributes.last_activity_at,
              analysis_version: repo.attributes.analysis_version,
              vcs_host: repo.attributes.vcs_host,
            })),
          }, null, 2),
        },
      ],
    };
  }

  private async getRepositoryMetrics(args: any) {
    if (!args.repo_id && !args.github_slug) {
      throw new McpError(
        ErrorCode.InvalidRequest,
        "Either repo_id or github_slug is required"
      );
    }

    let repoId = args.repo_id;

    // If github_slug provided, find the repository ID
    if (!repoId && args.github_slug) {
      const reposData = await this.makeRequest("repos", {
        "filter[github_slug]": args.github_slug,
      });

      if (reposData.data.length === 0) {
        throw new McpError(
          ErrorCode.InvalidRequest,
          `Repository not found: ${args.github_slug}`
        );
      }

      repoId = reposData.data[0].id;
    }

    // Get repository details
    const repoData = await this.makeRequest(`repos/${repoId}`);

    // Get latest snapshot for metrics
    const snapshotsData = await this.makeRequest(`repos/${repoId}/snapshots`, {
      "page[size]": 1,
    });

    // Get test coverage if available
    let testCoverage = null;
    try {
      const coverageData = await this.makeRequest(`repos/${repoId}/test_reports`, {
        "page[size]": 1,
      });
      if (coverageData.data.length > 0) {
        testCoverage = coverageData.data[0].attributes;
      }
    } catch (error) {
      // Test coverage might not be available
      console.error("Test coverage not available:", error);
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            repository: {
              id: repoData.data.id,
              github_slug: repoData.data.attributes.github_slug,
              name: repoData.data.attributes.human_name,
              maintainability_score: repoData.data.attributes.score,
              analysis_version: repoData.data.attributes.analysis_version,
              last_activity: repoData.data.attributes.last_activity_at,
            },
            latest_snapshot: snapshotsData.data.length > 0 ? {
              commit_sha: snapshotsData.data[0].attributes.commit_sha,
              committed_at: snapshotsData.data[0].attributes.committed_at,
              lines_of_code: snapshotsData.data[0].attributes.lines_of_code,
              worker_version: snapshotsData.data[0].attributes.worker_version,
            } : null,
            test_coverage: testCoverage,
          }, null, 2),
        },
      ],
    };
  }

  private async getIssues(args: any) {
    const params: any = {
      "page[size]": args.limit || 100,
    };

    if (args.categories?.length) {
      params["filter[categories]"] = args.categories.join(",");
    }

    if (args.engine_names?.length) {
      params["filter[engine_names]"] = args.engine_names.join(",");
    }

    if (args.status) {
      params["filter[status]"] = args.status;
    }

    if (args.severity) {
      params["filter[severity]"] = args.severity;
    }

    const data = await this.makeRequest(`repos/${args.repo_id}/issues`, params);

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            total_issues: data.meta?.total_count || data.data.length,
            issues: data.data.map((issue: CodeClimateIssue) => ({
              id: issue.id,
              check_name: issue.attributes.check_name,
              description: issue.attributes.description,
              categories: issue.attributes.categories,
              engine_name: issue.attributes.engine_name,
              language: issue.attributes.language,
              severity: issue.attributes.severity,
              status: issue.attributes.status,
              location: {
                path: issue.attributes.location.path,
                lines: issue.attributes.location.lines,
              },
              remediation_points: issue.attributes.remediation_points,
              fingerprint: issue.attributes.fingerprint,
            })),
          }, null, 2),
        },
      ],
    };
  }

  private async getSnapshots(args: any) {
    const params = {
      "page[size]": args.limit || 20,
    };

    const data = await this.makeRequest(`repos/${args.repo_id}/snapshots`, params);

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            snapshots: data.data.map((snapshot: CodeClimateSnapshot) => ({
              id: snapshot.id,
              commit_sha: snapshot.attributes.commit_sha,
              committed_at: snapshot.attributes.committed_at,
              created_at: snapshot.attributes.created_at,
              lines_of_code: snapshot.attributes.lines_of_code,
              worker_version: snapshot.attributes.worker_version,
            })),
          }, null, 2),
        },
      ],
    };
  }

  private async analyzeTechnicalDebt(args: any) {
    let repoId = args.repo_id;

    // If github_slug provided, find the repository ID
    if (!repoId && args.github_slug) {
      const reposData = await this.makeRequest("repos", {
        "filter[github_slug]": args.github_slug,
      });

      if (reposData.data.length === 0) {
        throw new McpError(
          ErrorCode.InvalidRequest,
          `Repository not found: ${args.github_slug}`
        );
      }

      repoId = reposData.data[0].id;
    }

    if (!repoId) {
      throw new McpError(
        ErrorCode.InvalidRequest,
        "Either repo_id or github_slug is required"
      );
    }

    // Get repository metrics
    const repoData = await this.makeRequest(`repos/${repoId}`);

    // Get all issues for comprehensive analysis
    const issuesData = await this.makeRequest(`repos/${repoId}/issues`, {
      "page[size]": 500,
    });

    // Get historical snapshots if requested
    let trendData = null;
    if (args.include_trends !== false) {
      const snapshotsData = await this.makeRequest(`repos/${repoId}/snapshots`, {
        "page[size]": 10,
      });
      trendData = snapshotsData.data;
    }

    // Analyze issues by category and severity
    const issueAnalysis = this.analyzeIssues(issuesData.data);

    // Calculate technical debt metrics
    const debtMetrics = this.calculateDebtMetrics(repoData.data, issuesData.data);

    // Generate recommendations
    const recommendations = args.include_recommendations !== false
      ? this.generateRecommendations(repoData.data, issuesData.data, issueAnalysis)
      : [];

    const analysis = {
      repository: {
        id: repoData.data.id,
        github_slug: repoData.data.attributes.github_slug,
        name: repoData.data.attributes.human_name,
        maintainability_score: repoData.data.attributes.score,
      },
      debt_metrics: debtMetrics,
      issue_analysis: issueAnalysis,
      trends: trendData ? this.analyzeTrends(trendData) : null,
      recommendations: recommendations,
      analysis_timestamp: new Date().toISOString(),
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

  private analyzeIssues(issues: CodeClimateIssue[]) {
    const analysis = {
      total_issues: issues.length,
      by_category: {} as Record<string, number>,
      by_severity: {} as Record<string, number>,
      by_engine: {} as Record<string, number>,
      by_language: {} as Record<string, number>,
      total_remediation_points: 0,
      high_impact_issues: 0,
    };

    issues.forEach(issue => {
      // Count by category
      issue.attributes.categories.forEach(category => {
        analysis.by_category[category] = (analysis.by_category[category] || 0) + 1;
      });

      // Count by severity
      const severity = issue.attributes.severity || "unknown";
      analysis.by_severity[severity] = (analysis.by_severity[severity] || 0) + 1;

      // Count by engine
      const engine = issue.attributes.engine_name;
      analysis.by_engine[engine] = (analysis.by_engine[engine] || 0) + 1;

      // Count by language
      const language = issue.attributes.language || "unknown";
      analysis.by_language[language] = (analysis.by_language[language] || 0) + 1;

      // Sum remediation points
      analysis.total_remediation_points += issue.attributes.remediation_points || 0;

      // Count high impact issues (high remediation points)
      if ((issue.attributes.remediation_points || 0) > 100000) {
        analysis.high_impact_issues++;
      }
    });

    return analysis;
  }

  private calculateDebtMetrics(repo: any, issues: CodeClimateIssue[]) {
    const totalRemediationPoints = issues.reduce((sum, issue) =>
      sum + (issue.attributes.remediation_points || 0), 0);

    // Convert remediation points to time estimate (CodeClimate uses ~50 points per minute)
    const estimatedHours = Math.round(totalRemediationPoints / (50 * 60) * 100) / 100;

    return {
      maintainability_score: repo.attributes.score,
      total_remediation_points: totalRemediationPoints,
      estimated_remediation_hours: estimatedHours,
      estimated_remediation_days: Math.round(estimatedHours / 8 * 100) / 100,
      debt_ratio: this.calculateDebtRatio(repo.attributes.score),
      technical_debt_level: this.getTechnicalDebtLevel(repo.attributes.score),
    };
  }

  private calculateDebtRatio(score: number): string {
    if (score >= 90) return "Very Low";
    if (score >= 80) return "Low";
    if (score >= 70) return "Medium";
    if (score >= 60) return "High";
    return "Very High";
  }

  private getTechnicalDebtLevel(score: number): string {
    if (score >= 90) return "Excellent";
    if (score >= 80) return "Good";
    if (score >= 70) return "Acceptable";
    if (score >= 60) return "Concerning";
    return "Critical";
  }

  private analyzeTrends(snapshots: any[]) {
    if (snapshots.length < 2) {
      return { message: "Insufficient data for trend analysis" };
    }

    const sorted = snapshots.sort((a, b) =>
      new Date(b.attributes.committed_at).getTime() - new Date(a.attributes.committed_at).getTime()
    );

    const latest = sorted[0];
    const previous = sorted[1];

    return {
      latest_commit: latest.attributes.commit_sha,
      latest_date: latest.attributes.committed_at,
      lines_of_code_change: latest.attributes.lines_of_code - previous.attributes.lines_of_code,
      analysis_period: {
        from: previous.attributes.committed_at,
        to: latest.attributes.committed_at,
      },
    };
  }

  private generateRecommendations(repo: any, issues: CodeClimateIssue[], analysis: any) {
    const recommendations = [];

    // Score-based recommendations
    const score = repo.attributes.score;
    if (score < 60) {
      recommendations.push({
        priority: "HIGH",
        category: "Overall Quality",
        title: "Critical maintainability score",
        description: `Maintainability score is ${score}, indicating significant technical debt`,
        action: "Prioritize major refactoring efforts and code quality improvements",
        impact: "High - affects development velocity and code reliability",
      });
    } else if (score < 80) {
      recommendations.push({
        priority: "MEDIUM",
        category: "Overall Quality",
        title: "Below-average maintainability score",
        description: `Maintainability score is ${score}, room for improvement`,
        action: "Focus on systematic code quality improvements",
        impact: "Medium - gradual improvement in development efficiency",
      });
    }

    // Category-specific recommendations
    if (analysis.by_category.Complexity > 10) {
      recommendations.push({
        priority: "HIGH",
        category: "Complexity",
        title: "High complexity issues detected",
        description: `${analysis.by_category.Complexity} complexity issues found`,
        action: "Refactor complex functions and classes to improve readability",
        impact: "High - reduces maintenance burden and bug risk",
      });
    }

    if (analysis.by_category.Duplication > 5) {
      recommendations.push({
        priority: "MEDIUM",
        category: "Duplication",
        title: "Code duplication detected",
        description: `${analysis.by_category.Duplication} duplication issues found`,
        action: "Extract common code into reusable functions or modules",
        impact: "Medium - improves maintainability and reduces inconsistencies",
      });
    }

    if (analysis.by_category.Style > 20) {
      recommendations.push({
        priority: "LOW",
        category: "Style",
        title: "Style consistency issues",
        description: `${analysis.by_category.Style} style issues found`,
        action: "Implement automated code formatting and linting",
        impact: "Low - improves code consistency and readability",
      });
    }

    // High remediation effort recommendations
    if (analysis.high_impact_issues > 0) {
      recommendations.push({
        priority: "HIGH",
        category: "Technical Debt",
        title: "High-effort remediation items",
        description: `${analysis.high_impact_issues} issues require significant effort to resolve`,
        action: "Plan dedicated refactoring sprints for high-impact issues",
        impact: "High - major improvement in code quality and maintainability",
      });
    }

    return recommendations;
  }

  public async run(): Promise<void> {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error("CodeClimate MCP server running on stdio");
  }
}

const server = new CodeClimateServer();
server.run().catch(console.error);