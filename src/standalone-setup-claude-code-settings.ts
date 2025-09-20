import { homedir } from "os";
import { readFile, writeFile, mkdir } from "fs/promises";
// import { exec } from "child_process";
// import { promisify } from "util";

// const execAsync = promisify(exec);

export async function setupClaudeCodeSettings(
  settingsInput?: string,
  homeDir?: string,
) {
  const home = homeDir ?? homedir();
  const settingsPath = `${home}/.claude/settings.json`;
  console.log(`Setting up Claude settings at: ${settingsPath}`);

  // Ensure .claude directory exists
  console.log(`Creating .claude directory...`);
  await mkdir(`${home}/.claude`, { recursive: true });

  let settings: Record<string, unknown> = {};
  try {
    const existingSettings = await readFile(settingsPath, "utf-8");
    if (existingSettings.trim()) {
      settings = JSON.parse(existingSettings);
      console.log(`Loaded existing settings`);
    }
  } catch (error) {
    console.log(`No existing settings found, creating new ones`);
  }

  if (settingsInput && settingsInput.trim()) {
    try {
      const newSettings = JSON.parse(settingsInput);
      // Deep merge the settings
      settings = { ...settings, ...newSettings };
      console.log(`Merged custom settings`);
    } catch (error) {
      throw new Error(`Invalid settings JSON: ${error}`);
    }
  }

  // Write the settings file
  await writeFile(settingsPath, JSON.stringify(settings, null, 2));
  console.log(`Settings written to ${settingsPath}`);
}
