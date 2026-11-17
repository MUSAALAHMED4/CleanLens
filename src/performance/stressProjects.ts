import * as vscode from "vscode";
import { existsSync, promises as fs } from "node:fs";
import * as path from "node:path";
import type { StressService } from "./stressService";

/** Files copied from the bundled template (servers/projects/example). */
const TEMPLATE_FILES = ["server.yaml", "Dockerfile", "Dockerfile.dockerignore"];

/** A project name as `./stress server` accepts it: letters, digits, "_" and "-". */
const NAME = /^[A-Za-z0-9_-]+$/;

/** Where the user's own projects live: kept in the extension's storage, so updates never touch them. */
export function projectsDir(service: StressService): string {
  return path.join(service.dataDir, "servers", "projects");
}

/**
 * Creates a project for "run my project with chosen specs" from the bundled template,
 * then opens its server.yaml for editing. Resolves with the project name, or undefined
 * when the user cancelled.
 */
export async function addStressProject(service: StressService): Promise<string | undefined> {
  const name = await vscode.window.showInputBox({
    title: "CleanLens: Add Stress Test Project",
    prompt: "Project name (letters, digits, - and _). It runs in Docker with the specs you choose.",
    placeHolder: "myapp",
    validateInput: (value) => {
      if (!NAME.test(value)) return "Use letters, digits, - and _ only.";
      if (value === "example") return "\"example\" is the template's name: choose another.";
      return undefined;
    },
  });
  if (!name) return undefined;

  const target = path.join(projectsDir(service), name);
  const yaml = path.join(target, "server.yaml");
  if (!existsSync(yaml)) {
    const template = path.join(service.serviceDir, "servers", "projects", "example");
    await fs.mkdir(target, { recursive: true });
    for (const file of TEMPLATE_FILES) {
      let text = await fs.readFile(path.join(template, file), "utf8");
      if (file === "server.yaml") {
        text = text.replace(/^name: example$/m, `name: ${name}`).replace("server manage example", `server manage ${name}`);
      }
      await fs.writeFile(path.join(target, file), text, "utf8");
    }
  }
  await vscode.window.showTextDocument(vscode.Uri.file(yaml));
  vscode.window.showInformationMessage(
    `Project "${name}" is ready. Set "context" to your project's folder and adjust the command, then pick it in the test page.`
  );
  return name;
}
