import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const WATCHED_PATHS = [
	"src/",
	"prisma/",
	"package.json",
	"biome.json",
	".dependency-cruiser.cjs",
	".dependency-cruiser-known-violations.json",
	"knip.jsonc",
	".jscpd.json",
];

const FAST_GATES = [
	{ name: "check:style", args: ["run", "check:style"] },
	{ name: "check:arch", args: ["run", "check:arch"] },
	{ name: "check:structure", args: ["run", "check:structure"] },
	{ name: "check:catalog", args: ["run", "check:catalog"] },
	{ name: "check:deadcode", args: ["run", "check:deadcode"] },
	{ name: "check:duplication", args: ["run", "check:duplication"] },
	{ name: "typecheck", args: ["run", "typecheck"] },
];

const readStdin = () => {
	try {
		return fs.readFileSync(0, "utf8");
	} catch {
		return "";
	}
};

const emit = (obj) => {
	process.stdout.write(`${JSON.stringify(obj)}\n`);
};

try {
	const raw = readStdin().trim();
	if (!raw) {
		emit({ decision: "allow" });
		process.exit(0);
	}

	const payload = JSON.parse(raw);

	// Prevent infinite loops and skip non-normal terminations
	if (payload.terminationReason !== "NO_TOOL_CALL" || payload.continuationActive === true) {
		emit({ decision: "allow" });
		process.exit(0);
	}

	const repoRoot =
		payload.workspacePaths?.[0] || payload.cwd || path.resolve(import.meta.dirname, "..", "..");

	let dirtyOutput = "";
	try {
		dirtyOutput = execFileSync("git", ["status", "--porcelain", "--", ...WATCHED_PATHS], {
			cwd: repoRoot,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
		}).trim();
	} catch {
		emit({ decision: "allow" });
		process.exit(0);
	}

	// No code or verification config changes -> allow stopping immediately
	if (!dirtyOutput) {
		emit({ decision: "allow" });
		process.exit(0);
	}

	const runNpm = (args) => {
		if (process.platform === "win32") {
			return execFileSync(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", "npm", ...args], {
				cwd: repoRoot,
				encoding: "utf8",
				stdio: ["ignore", "pipe", "pipe"],
			});
		}
		return execFileSync("npm", args, {
			cwd: repoRoot,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
		});
	};

	for (const gate of FAST_GATES) {
		try {
			runNpm(gate.args);
		} catch (error) {
			const stdout = error.stdout?.toString?.() ?? "";
			const stderr = error.stderr?.toString?.() ?? "";
			const details = `${stdout}\n${stderr}`.trim().slice(0, 2000);
			emit({
				decision: "continue",
				reason: `Stop verification gate failed on \`npm run ${gate.name}\`:\n${details}\nFix the violation(s) and run \`npm run verify\` before finishing.`,
			});
			process.exit(0);
		}
	}

	emit({ decision: "allow" });
} catch {
	emit({ decision: "allow" });
}
