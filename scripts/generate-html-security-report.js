#!/usr/bin/env node

/**
 * Generate HTML Security Report from Trivy scan results
 * Usage: node generate-html-security-report.js <scan-directory> [output-file]
 */

const fs = require("fs");
const path = require("path");

function formatMarkdownToHTML(markdown) {
  if (!markdown) return "";

  return (
    markdown
      // Headers
      .replace(/^### (.*$)/gm, "<h3>$1</h3>")
      .replace(/^## (.*$)/gm, "<h2>$1</h2>")
      .replace(/^# (.*$)/gm, "<h1>$1</h1>")

      // Bold and italic
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.*?)\*/g, "<em>$1</em>")

      // Code blocks
      .replace(
        /```([\s\S]*?)```/g,
        '<pre style="background: #f4f4f4; padding: 15px; border-radius: 8px; overflow-x: auto;"><code>$1</code></pre>',
      )
      .replace(
        /`(.*?)`/g,
        '<code style="background: #f4f4f4; padding: 2px 6px; border-radius: 4px;">$1</code>',
      )

      // Lists
      .replace(/^- (.*$)/gm, "<li>$1</li>")
      .replace(/(<li>.*<\/li>)/gs, "<ul>$1</ul>")

      // Status indicators
      .replace(/✅/g, '<span style="color: #38a169;">✅</span>')
      .replace(/⚠️/g, '<span style="color: #d69e2e;">⚠️</span>')
      .replace(/❌/g, '<span style="color: #e53e3e;">❌</span>')
      .replace(/🔥/g, '<span style="color: #dd6b20;">🔥</span>')

      // Line breaks
      .replace(/\n\n/g, "</p><p>")
      .replace(/^/, "<p>")
      .replace(/$/, "</p>")

      // Clean up empty paragraphs
      .replace(/<p><\/p>/g, "")
      .replace(/<p>\s*<h/g, "<h")
      .replace(/<\/h([1-6])>\s*<\/p>/g, "</h$1>")
      .replace(/<p>\s*<ul>/g, "<ul>")
      .replace(/<\/ul>\s*<\/p>/g, "</ul>")
      .replace(/<p>\s*<pre>/g, "<pre>")
      .replace(/<\/pre>\s*<\/p>/g, "</pre>")
  );
}

function generateHTMLReport(
  scanDir,
  outputFile = "trivy-security-report.html",
) {
  const reportData = {
    timestamp: new Date().toISOString(),
    scanDirectory: scanDir,
    vulnerabilities: [],
    secrets: [],
    configs: [],
    analysis: "",
    remediation: "",
    dashboard: "",
  };

  // Read scan files
  try {
    if (fs.existsSync(path.join(scanDir, "filesystem-scan.json"))) {
      const vulnData = JSON.parse(
        fs.readFileSync(path.join(scanDir, "filesystem-scan.json"), "utf8"),
      );
      reportData.vulnerabilities = vulnData.Results || [];
    }

    if (fs.existsSync(path.join(scanDir, "secrets-scan.json"))) {
      const secretData = JSON.parse(
        fs.readFileSync(path.join(scanDir, "secrets-scan.json"), "utf8"),
      );
      reportData.secrets = secretData.Results || [];
    }

    if (fs.existsSync(path.join(scanDir, "config-scan.json"))) {
      const configData = JSON.parse(
        fs.readFileSync(path.join(scanDir, "config-scan.json"), "utf8"),
      );
      reportData.configs = configData.Results || [];
    }

    // Read analysis files
    const analysisFiles = fs
      .readdirSync(scanDir)
      .filter(
        (f) =>
          f.endsWith("-analysis.md") ||
          f.endsWith("-dashboard.md") ||
          f.endsWith("-plan.md"),
      );
    analysisFiles.forEach((file) => {
      const content = fs.readFileSync(path.join(scanDir, file), "utf8");
      if (file.includes("analysis")) reportData.analysis = content;
      if (file.includes("remediation") || file.includes("plan"))
        reportData.remediation = content;
      if (file.includes("dashboard")) reportData.dashboard = content;
    });
  } catch (error) {
    console.error("Error reading scan files:", error.message);
  }

  // Count findings
  const vulnCount = reportData.vulnerabilities.reduce(
    (acc, result) =>
      acc + (result.Vulnerabilities ? result.Vulnerabilities.length : 0),
    0,
  );
  const secretCount = reportData.secrets.reduce(
    (acc, result) => acc + (result.Secrets ? result.Secrets.length : 0),
    0,
  );
  const configCount = reportData.configs.reduce(
    (acc, result) =>
      acc + (result.Misconfigurations ? result.Misconfigurations.length : 0),
    0,
  );

  // Calculate security score (simple heuristic)
  let score = 10;
  score -= vulnCount * 0.5; // Each vulnerability reduces score
  score -= secretCount * 1.0; // Secrets are more serious
  score -= configCount * 0.2; // Config issues are less critical
  score = Math.max(0, Math.min(10, score));

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Trivy Security Report</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; background: #f5f7fa; }
        .container { max-width: 1200px; margin: 0 auto; padding: 20px; }
        .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 40px; border-radius: 12px; margin-bottom: 30px; text-align: center; }
        .header h1 { font-size: 2.5rem; margin-bottom: 10px; }
        .header p { font-size: 1.2rem; opacity: 0.9; }
        .metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 20px; margin-bottom: 30px; }
        .metric-card { background: white; padding: 30px; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.1); text-align: center; border-left: 4px solid #4299e1; }
        .metric-value { font-size: 3rem; font-weight: bold; margin: 15px 0; }
        .metric-label { color: #666; font-size: 1.1rem; }
        .score-excellent { color: #38a169; }
        .score-good { color: #3182ce; }
        .score-warning { color: #d69e2e; }
        .score-danger { color: #e53e3e; }
        .section { background: white; margin: 20px 0; padding: 30px; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.1); }
        .section h2 { color: #2d3748; margin-bottom: 20px; padding-bottom: 10px; border-bottom: 2px solid #e2e8f0; }
        .finding { background: #f7fafc; padding: 15px; margin: 10px 0; border-radius: 8px; border-left: 4px solid #4299e1; }
        .severity-critical { border-left-color: #e53e3e; background: #fff5f5; }
        .severity-high { border-left-color: #dd6b20; background: #fffbf0; }
        .severity-medium { border-left-color: #d69e2e; background: #fffff0; }
        .severity-low { border-left-color: #38a169; background: #f0fff4; }
        .badge { display: inline-block; padding: 4px 12px; border-radius: 20px; font-size: 0.9rem; font-weight: 600; margin-right: 10px; }
        .badge-critical { background: #fed7d7; color: #742a2a; }
        .badge-high { background: #fbd38d; color: #744210; }
        .badge-medium { background: #faf089; color: #744210; }
        .badge-low { background: #c6f6d5; color: #22543d; }
        .no-findings { text-align: center; color: #38a169; font-size: 1.2rem; padding: 40px; }
        .timestamp { text-align: center; color: #666; margin-top: 30px; padding: 20px; background: white; border-radius: 8px; }
        @media (max-width: 768px) { .header h1 { font-size: 2rem; } .metrics { grid-template-columns: 1fr; } }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>🛡️ Security Assessment Report</h1>
            <p>Trivy Security Scan Results</p>
            <p><small>Generated: ${new Date(reportData.timestamp).toLocaleString()}</small></p>
        </div>

        <div class="metrics">
            <div class="metric-card">
                <div class="metric-value ${score >= 8 ? "score-excellent" : score >= 6 ? "score-good" : score >= 4 ? "score-warning" : "score-danger"}">${score.toFixed(1)}/10</div>
                <div class="metric-label">Security Score</div>
            </div>
            <div class="metric-card">
                <div class="metric-value ${vulnCount === 0 ? "score-excellent" : vulnCount < 5 ? "score-good" : "score-warning"}">${vulnCount}</div>
                <div class="metric-label">Vulnerabilities</div>
            </div>
            <div class="metric-card">
                <div class="metric-value ${secretCount === 0 ? "score-excellent" : "score-danger"}">${secretCount}</div>
                <div class="metric-label">Secrets Found</div>
            </div>
            <div class="metric-card">
                <div class="metric-value ${configCount === 0 ? "score-excellent" : configCount < 3 ? "score-good" : "score-warning"}">${configCount}</div>
                <div class="metric-label">Config Issues</div>
            </div>
        </div>

        <div class="section">
            <h2>📊 Executive Summary</h2>
            ${reportData.analysis ? formatMarkdownToHTML(reportData.analysis.substring(0, 1500)) : "<p>No detailed analysis available.</p>"}
        </div>

        <div class="section">
            <h2>🔍 Vulnerability Details</h2>
            ${
              vulnCount === 0
                ? '<div class="no-findings">✅ No vulnerabilities detected! Your application is secure.</div>'
                : reportData.vulnerabilities
                    .map((result) =>
                      result.Vulnerabilities
                        ? result.Vulnerabilities.map(
                            (vuln) => `
                        <div class="finding severity-${vuln.Severity.toLowerCase()}">
                            <span class="badge badge-${vuln.Severity.toLowerCase()}">${vuln.Severity}</span>
                            <strong>${vuln.VulnerabilityID}</strong> - ${vuln.Title || "Unknown"}<br>
                            <small>Package: ${vuln.PkgName} | Installed: ${vuln.InstalledVersion} | Fixed: ${vuln.FixedVersion || "Not available"}</small>
                        </div>
                    `,
                          ).join("")
                        : "",
                    )
                    .join("")
            }
        </div>

        <div class="section">
            <h2>🔐 Configuration Issues</h2>
            ${
              configCount === 0
                ? '<div class="no-findings">✅ No configuration issues detected! Your setup is secure.</div>'
                : reportData.configs
                    .map((result) =>
                      result.Misconfigurations
                        ? result.Misconfigurations.map(
                            (config) => `
                        <div class="finding severity-${config.Severity.toLowerCase()}">
                            <span class="badge badge-${config.Severity.toLowerCase()}">${config.Severity}</span>
                            <strong>${config.ID}</strong> - ${config.Title}<br>
                            <p>${config.Description}</p>
                            <small>File: ${result.Target}</small>
                        </div>
                    `,
                          ).join("")
                        : "",
                    )
                    .join("")
            }
        </div>

        <div class="section">
            <h2>🔑 Secret Detection</h2>
            ${
              secretCount === 0
                ? '<div class="no-findings">✅ No secrets detected! Your codebase is clean.</div>'
                : reportData.secrets
                    .map((result) =>
                      result.Secrets
                        ? result.Secrets.map(
                            (secret) => `
                        <div class="finding severity-critical">
                            <span class="badge badge-critical">SECRET</span>
                            <strong>${secret.Title}</strong><br>
                            <small>File: ${result.Target} | Line: ${secret.StartLine || "Unknown"}</small>
                        </div>
                    `,
                          ).join("")
                        : "",
                    )
                    .join("")
            }
        </div>

        ${
          reportData.remediation
            ? `
        <div class="section">
            <h2>🔧 Remediation Plan</h2>
            ${formatMarkdownToHTML(reportData.remediation.substring(0, 2000))}
        </div>
        `
            : ""
        }

        <div class="timestamp">
            Report generated from: <strong>${reportData.scanDirectory}</strong><br>
            <small>Powered by Trivy Security Scanner</small>
        </div>
    </div>
</body>
</html>`;

  const outputPath = path.resolve(outputFile);
  fs.writeFileSync(outputPath, html, "utf8");
  console.log(`✅ HTML security report generated: ${outputPath}`);
  return outputPath;
}

// CLI usage
if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error(
      "Usage: node generate-html-security-report.js <scan-directory> [output-file]",
    );
    process.exit(1);
  }

  const scanDir = args[0];
  const outputFile = args[1] || "trivy-security-report.html";

  if (!fs.existsSync(scanDir)) {
    console.error(`Error: Scan directory does not exist: ${scanDir}`);
    process.exit(1);
  }

  generateHTMLReport(scanDir, outputFile);
}

module.exports = { generateHTMLReport };
