import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const readStdin = () => {
	try {
		return fs.readFileSync(0, "utf8");
	} catch {
		return "";
	}
};

const toPosix = (filePath) => filePath.split(path.sep).join("/");

const emit = (obj) => {
	process.stdout.write(`${JSON.stringify(obj)}\n`);
};

try {
	const raw = readStdin().trim();
	if (!raw) {
		emit({});
		process.exit(0);
	}

	const payload = JSON.parse(raw);
	if (payload.error) {
		emit({});
		process.exit(0);
	}

	const targetPath = payload.toolCall?.args?.Path;
	const repoRoot =
		payload.workspacePaths?.[0] || payload.cwd || path.resolve(import.meta.dirname, "..", "..");

	if (!targetPath || typeof targetPath !== "string" || !fs.existsSync(targetPath)) {
		emit({});
		process.exit(0);
	}

	const relPath = toPosix(path.relative(repoRoot, targetPath));
	if (!relPath.startsWith("src/") || !relPath.endsWith(".ts")) {
		emit({});
		process.exit(0);
	}

	const biomeJsBin = path.join(repoRoot, "node_modules", "@biomejs", "biome", "bin", "biome");

	if (!fs.existsSync(biomeJsBin)) {
		emit({});
		process.exit(0);
	}

	try {
		execFileSync(process.execPath, [biomeJsBin, "check", targetPath], {
			cwd: repoRoot,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
		});
		emit({});
	} catch (error) {
		const stdout = error.stdout?.toString?.() ?? "";
		const stderr = error.stderr?.toString?.() ?? "";
		const details = `${stdout}\n${stderr}`.trim().slice(0, 1500);
		emit({
			overwriteResult: `File updated (${relPath}), but Biome reported lint/format issues:\n${details}\nFix these issues (or run \`npm run check\`) before finishing.`,
		});
	}
} catch {
	emit({});
}
