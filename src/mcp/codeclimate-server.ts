#!/usr/bin/env node
// CodeClimate MCP Server - Provides comprehensive CodeClimate integration for technical debt analysis

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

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

// Configuration from environment variables
const config: CodeClimateConfig = {
  apiToken: process.env.CODECLIMATE_API_TOKEN || "",
  baseUrl: "https://api.codeclimate.com/v1",
};

// Create MCP server instance
const server = new McpServer({
  name: "CodeClimate MCP Server",
  version: "1.0.0",
});

// Helper function to make CodeClimate API requests
async function makeRequest(
  endpoint: string,
  params: Record<string, any> = {},
): Promise<any> {
  if (!config.apiToken) {
    throw new Error(
      "CodeClimate API token is required. Set CODECLIMATE_API_TOKEN environment variable.",
    );
  }

  const url = new URL(`${config.baseUrl}/${endpoint}`);

  // Add query parameters
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      if (Array.isArray(value)) {
        value.forEach((v) => url.searchParams.append(`${key}[]`, v.toString()));
      } else {
        url.searchParams.append(key, value.toString());
      }
    }
  });

  const response = await fetch(url.toString(), {
    headers: {
      Authorization: `Token token=${config.apiToken}`,
      Accept: "application/vnd.api+json",
      "Content-Type": "application/vnd.api+json",
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`CodeClimate API error (${response.status}): ${errorText}`);
  }

  return await response.json();
}

// Tool: Get repositories
server.tool(
  "codeclimate_get_repositories",
  "List CodeClimate repositories for the authenticated user. Example: codeclimate_get_repositories({github_slug: 'owner/repo', limit: 10})",
  {
    github_slug: z
      .string()
      .optional()
      .describe("Filter by GitHub repository slug (owner/repo)"),
    limit: z
      .number()
      .optional()
      .describe("Maximum number of repositories to return (default: 50)"),
  },
  async (args) => {
    try {
      const params: any = {
        "page[size]": args.limit || 50,
      };

      if (args.github_slug) {
        params["filter[github_slug]"] = args.github_slug;
      }

      const data = await makeRequest("repos", params);

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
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
            text: `Error retrieving CodeClimate repositories: ${errorMessage}`,
          },
        ],
        isError: true,
      };
    }
  },
);

// Tool: Get repository metrics
server.tool(
  "codeclimate_get_repository_metrics",
  "Get detailed metrics and maintainability score for a repository. Example: codeclimate_get_repository_metrics({repo_id: '12345'})",
  {
    repo_id: z.string().describe("CodeClimate repository ID"),
    github_slug: z
      .string()
      .optional()
      .describe("GitHub repository slug (alternative to repo_id)"),
  },
  async (args) => {
    try {
      let repoId = args.repo_id;

      // If github_slug provided, find the repository ID
      if (!repoId && args.github_slug) {
        const reposData = await makeRequest("repos", {
          "filter[github_slug]": args.github_slug,
        });

        if (reposData.data.length === 0) {
          throw new Error(`Repository not found: ${args.github_slug}`);
        }

        repoId = reposData.data[0].id;
      }

      if (!repoId) {
        throw new Error("Either repo_id or github_slug is required");
      }

      // Get repository details
      const repoData = await makeRequest(`repos/${repoId}`);

      // Get latest snapshot for metrics
      const snapshotsData = await makeRequest(`repos/${repoId}/snapshots`, {
        "page[size]": 1,
      });

      // Get test coverage if available
      let testCoverage = null;
      try {
        const coverageData = await makeRequest(`repos/${repoId}/test_reports`, {
          "page[size]": 1,
        });
        if (coverageData.data.length > 0) {
          testCoverage = coverageData.data[0].attributes;
        }
      } catch (error) {
        // Test coverage might not be available
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                repository: {
                  id: repoData.data.id,
                  github_slug: repoData.data.attributes.github_slug,
                  name: repoData.data.attributes.human_name,
                  maintainability_score: repoData.data.attributes.score,
                  analysis_version: repoData.data.attributes.analysis_version,
                  last_activity: repoData.data.attributes.last_activity_at,
                },
                latest_snapshot:
                  snapshotsData.data.length > 0
                    ? {
                        commit_sha: snapshotsData.data[0].attributes.commit_sha,
                        committed_at:
                          snapshotsData.data[0].attributes.committed_at,
                        lines_of_code:
                          snapshotsData.data[0].attributes.lines_of_code,
                        worker_version:
                          snapshotsData.data[0].attributes.worker_version,
                      }
                    : null,
                test_coverage: testCoverage,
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
            text: `Error retrieving repository metrics: ${errorMessage}`,
          },
        ],
        isError: true,
      };
    }
  },
);

// Tool: Get issues
server.tool(
  "codeclimate_get_issues",
  "Retrieve code quality issues and technical debt items. Example: codeclimate_get_issues({repo_id: '12345', categories: ['Complexity'], limit: 50})",
  {
    repo_id: z.string().describe("CodeClimate repository ID"),
    categories: z
      .array(z.string())
      .optional()
      .describe(
        "Filter by issue categories (Complexity, Duplication, Style, etc.)",
      ),
    engine_names: z
      .array(z.string())
      .optional()
      .describe("Filter by analysis engines (eslint, rubocop, etc.)"),
    status: z
      .string()
      .optional()
      .describe("Filter by status (open, confirmed, fixed, etc.)"),
    severity: z
      .string()
      .optional()
      .describe("Filter by severity (info, minor, major, critical, blocker)"),
    limit: z
      .number()
      .optional()
      .describe("Maximum number of issues to return (default: 100)"),
  },
  async (args) => {
    try {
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

      const data = await makeRequest(`repos/${args.repo_id}/issues`, params);

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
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
            text: `Error retrieving CodeClimate issues: ${errorMessage}`,
          },
        ],
        isError: true,
      };
    }
  },
);

// Tool: Get snapshots
server.tool(
  "codeclimate_get_snapshots",
  "Get analysis snapshots and historical data. Example: codeclimate_get_snapshots({repo_id: '12345', limit: 10})",
  {
    repo_id: z.string().describe("CodeClimate repository ID"),
    limit: z
      .number()
      .optional()
      .describe("Maximum number of snapshots to return (default: 20)"),
  },
  async (args) => {
    try {
      const params = {
        "page[size]": args.limit || 20,
      };

      const data = await makeRequest(`repos/${args.repo_id}/snapshots`, params);

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                snapshots: data.data.map((snapshot: any) => ({
                  id: snapshot.id,
                  commit_sha: snapshot.attributes.commit_sha,
                  committed_at: snapshot.attributes.committed_at,
                  created_at: snapshot.attributes.created_at,
                  lines_of_code: snapshot.attributes.lines_of_code,
                  worker_version: snapshot.attributes.worker_version,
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
            text: `Error retrieving snapshots: ${errorMessage}`,
          },
        ],
        isError: true,
      };
    }
  },
);

// Tool: Comprehensive technical debt analysis
server.tool(
  "codeclimate_analyze_technical_debt",
  "Comprehensive technical debt analysis with business impact assessment. Example: codeclimate_analyze_technical_debt({repo_id: '12345', include_trends: true})",
  {
    repo_id: z.string().optional().describe("CodeClimate repository ID"),
    github_slug: z
      .string()
      .optional()
      .describe("GitHub repository slug (alternative to repo_id)"),
    include_trends: z
      .boolean()
      .optional()
      .describe("Include historical trend analysis (default: true)"),
    include_recommendations: z
      .boolean()
      .optional()
      .describe("Include actionable recommendations (default: true)"),
  },
  async (args) => {
    try {
      let repoId = args.repo_id;

      // If github_slug provided, find the repository ID
      if (!repoId && args.github_slug) {
        const reposData = await makeRequest("repos", {
          "filter[github_slug]": args.github_slug,
        });

        if (reposData.data.length === 0) {
          throw new Error(`Repository not found: ${args.github_slug}`);
        }

        repoId = reposData.data[0].id;
      }

      if (!repoId) {
        throw new Error("Either repo_id or github_slug is required");
      }

      // Get repository metrics
      const repoData = await makeRequest(`repos/${repoId}`);

      // Get all issues for comprehensive analysis
      const issuesData = await makeRequest(`repos/${repoId}/issues`, {
        "page[size]": 500,
      });

      // Get historical snapshots if requested
      let trendData = null;
      if (args.include_trends !== false) {
        const snapshotsData = await makeRequest(`repos/${repoId}/snapshots`, {
          "page[size]": 10,
        });
        trendData = snapshotsData.data;
      }

      // Analyze issues by category and severity
      const issueAnalysis = analyzeIssues(issuesData.data);

      // Calculate technical debt metrics
      const debtMetrics = calculateDebtMetrics(repoData.data, issuesData.data);

      // Generate recommendations
      const recommendations =
        args.include_recommendations !== false
          ? generateRecommendations(
              repoData.data,
              issuesData.data,
              issueAnalysis,
            )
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
        trends: trendData ? analyzeTrends(trendData) : null,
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

// Helper function to analyze issues
function analyzeIssues(issues: CodeClimateIssue[]) {
  const analysis = {
    total_issues: issues.length,
    by_category: {} as Record<string, number>,
    by_severity: {} as Record<string, number>,
    by_engine: {} as Record<string, number>,
    by_language: {} as Record<string, number>,
    total_remediation_points: 0,
    high_impact_issues: 0,
  };

  issues.forEach((issue) => {
    // Count by category
    issue.attributes.categories.forEach((category) => {
      analysis.by_category[category] =
        (analysis.by_category[category] || 0) + 1;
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
    analysis.total_remediation_points +=
      issue.attributes.remediation_points || 0;

    // Count high impact issues (high remediation points)
    if ((issue.attributes.remediation_points || 0) > 100000) {
      analysis.high_impact_issues++;
    }
  });

  return analysis;
}

// Helper function to calculate debt metrics
function calculateDebtMetrics(repo: any, issues: CodeClimateIssue[]) {
  const totalRemediationPoints = issues.reduce(
    (sum, issue) => sum + (issue.attributes.remediation_points || 0),
    0,
  );

  // Convert remediation points to time estimate (CodeClimate uses ~50 points per minute)
  const estimatedHours =
    Math.round((totalRemediationPoints / (50 * 60)) * 100) / 100;

  return {
    maintainability_score: repo.attributes.score,
    total_remediation_points: totalRemediationPoints,
    estimated_remediation_hours: estimatedHours,
    estimated_remediation_days: Math.round((estimatedHours / 8) * 100) / 100,
    debt_ratio: calculateDebtRatio(repo.attributes.score),
    technical_debt_level: getTechnicalDebtLevel(repo.attributes.score),
  };
}

// Helper function to calculate debt ratio
function calculateDebtRatio(score: number): string {
  if (score >= 90) return "Very Low";
  if (score >= 80) return "Low";
  if (score >= 70) return "Medium";
  if (score >= 60) return "High";
  return "Very High";
}

// Helper function to get technical debt level
function getTechnicalDebtLevel(score: number): string {
  if (score >= 90) return "Excellent";
  if (score >= 80) return "Good";
  if (score >= 70) return "Acceptable";
  if (score >= 60) return "Concerning";
  return "Critical";
}

// Helper function to analyze trends
function analyzeTrends(snapshots: any[]) {
  if (snapshots.length < 2) {
    return { message: "Insufficient data for trend analysis" };
  }

  const sorted = snapshots.sort(
    (a, b) =>
      new Date(b.attributes.committed_at).getTime() -
      new Date(a.attributes.committed_at).getTime(),
  );

  const latest = sorted[0];
  const previous = sorted[1];

  return {
    latest_commit: latest.attributes.commit_sha,
    latest_date: latest.attributes.committed_at,
    lines_of_code_change:
      latest.attributes.lines_of_code - previous.attributes.lines_of_code,
    analysis_period: {
      from: previous.attributes.committed_at,
      to: latest.attributes.committed_at,
    },
  };
}

// Helper function to generate recommendations
function generateRecommendations(
  repo: any,
  _issues: CodeClimateIssue[],
  analysis: any,
) {
  const recommendations = [];

  // Score-based recommendations
  const score = repo.attributes.score;
  if (score < 60) {
    recommendations.push({
      priority: "HIGH",
      category: "Overall Quality",
      title: "Critical maintainability score",
      description: `Maintainability score is ${score}, indicating significant technical debt`,
      action:
        "Prioritize major refactoring efforts and code quality improvements",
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
  console.error("Failed to start CodeClimate MCP server:", error);
  process.exit(1);
});
