import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, "src");

const CONTAINER_DIRS_WITHOUT_BARREL = new Set([
	"src",
	"src/modules",
	"src/interfaces",
	"src/infrastructure/database",
	"src/interfaces/telegram/features",
]);

const KEBAB_DIR_PATTERN = /^[a-z0-9-]+$/;
const KEBAB_FILE_PATTERN = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.ts$/;
const KEBAB_TEST_FILE_PATTERN = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.test\.ts$/;

const KEBAB_ROLE_RULES = [
	{
		dirPattern: /^src\/modules\/[^/]+\/application\/(commands|queries|actions)$/,
		filePattern: /^[a-z0-9-]+\.use-case\.ts$/,
		expected: "<kebab-case>.use-case.ts",
	},
	{
		dirPattern: /^src\/modules\/[^/]+\/application\/dto$/,
		filePattern: /^[a-z0-9-]+\.dto\.ts$/,
		expected: "<kebab-case>.dto.ts",
	},
	{
		dirPattern: /^src\/modules\/[^/]+\/domain\/entities$/,
		filePattern: /^[a-z0-9-]+\.entity\.ts$/,
		expected: "<kebab-case>.entity.ts",
	},
	{
		dirPattern: /^src\/modules\/[^/]+\/domain\/errors$/,
		filePattern: /^[a-z0-9-]+\.error\.ts$/,
		expected: "<kebab-case>.error.ts",
	},
	{
		dirPattern: /^src\/modules\/[^/]+\/domain\/events$/,
		filePattern: /^[a-z0-9-]+\.event\.ts$/,
		expected: "<kebab-case>.event.ts",
	},
	{
		dirPattern: /^src\/modules\/[^/]+\/domain\/ports$/,
		filePattern: /^[a-z0-9-]+\.(repository|gateway|port)\.ts$/,
		expected: "<kebab-case>.(repository|gateway|port).ts",
	},
	{
		dirPattern: /^src\/modules\/[^/]+\/infrastructure\/persistence$/,
		filePattern: /^prisma-[a-z0-9-]+\.repository\.ts$/,
		expected: "prisma-<kebab-case>.repository.ts",
	},
	{
		dirPattern: /^src\/modules\/[^/]+\/infrastructure\/gateways$/,
		filePattern: /^[a-z0-9-]+\.(gateway|adapter)\.ts$/,
		expected: "<kebab-case>.(gateway|adapter).ts",
	},
	{
		dirPattern: /^src\/modules\/[^/]+\/infrastructure\/listeners$/,
		filePattern: /^[a-z0-9-]+\.listener\.ts$/,
		expected: "<kebab-case>.listener.ts",
	},
	{
		dirPattern: /^src\/modules\/[^/]+\/infrastructure\/schedulers$/,
		filePattern: /^[a-z0-9-]+\.scheduler\.ts$/,
		expected: "<kebab-case>.scheduler.ts",
	},
	{
		dirPattern: /^src\/interfaces\/telegram\/.*\/commands$/,
		filePattern: /^[a-z0-9-]+\.command\.ts$/,
		expected: "<kebab-case>.command.ts",
	},
	{
		dirPattern: /^src\/interfaces\/telegram\/.*\/handlers$/,
		filePattern: /^[a-z0-9-]+\.handler\.ts$/,
		expected: "<kebab-case>.handler.ts",
	},
	{
		dirPattern: /^src\/interfaces\/telegram\/.*\/listeners$/,
		filePattern: /^[a-z0-9-]+\.listener\.ts$/,
		expected: "<kebab-case>.listener.ts",
	},
	{
		dirPattern: /^src\/interfaces\/telegram\/.*\/wizards$/,
		filePattern: /^[a-z0-9-]+\.wizard\.ts$/,
		expected: "<kebab-case>.wizard.ts",
	},
	{
		dirPattern: /^src\/interfaces\/telegram\/.*\/guards$/,
		filePattern: /^[a-z0-9-]+\.guard\.ts$/,
		expected: "<kebab-case>.guard.ts",
	},
	{
		dirPattern: /^src\/interfaces\/telegram\/.*\/decorators$/,
		filePattern: /^[a-z0-9-]+\.decorator\.ts$/,
		expected: "<kebab-case>.decorator.ts",
	},
	{
		dirPattern: /^src\/shared\/errors$/,
		filePattern: /^[a-z0-9-]+\.error\.ts$/,
		expected: "<kebab-case>.error.ts",
	},
	{
		dirPattern: /^src\/shared\/ports$/,
		filePattern: /^[a-z0-9-]+\.port\.ts$/,
		expected: "<kebab-case>.port.ts",
	},
	{
		dirPattern: /\/(constants|utils|helpers|types)$/,
		filePattern: /^[a-z0-9-]+\.ts$/,
		expected: "<kebab-case>.ts",
	},
];

const toPosix = (filePath) => filePath.split(path.sep).join("/");
const errors = [];

const walkDir = (dirPath) => {
	const relDir = toPosix(path.relative(ROOT, dirPath));
	const entries = fs.readdirSync(dirPath, { withFileTypes: true });
	const dirName = path.basename(dirPath);

	if (relDir !== "src" && !KEBAB_DIR_PATTERN.test(dirName)) {
		errors.push(`Directory name must be kebab-case: ${relDir}`);
	}

	if (dirName === "tests") {
		for (const entry of entries) {
			if (!entry.isFile()) {
				continue;
			}
			const relFile = `${relDir}/${entry.name}`;
			if (entry.name === "index.ts") {
				errors.push(`Forbidden barrel inside tests/: ${relFile}`);
			} else if (!entry.name.endsWith(".test.ts")) {
				errors.push(`Test file must end with .test.ts: ${relFile}`);
			} else if (!KEBAB_TEST_FILE_PATTERN.test(entry.name)) {
				errors.push(`Test file name must be kebab-case (<kebab-case>.test.ts): ${relFile}`);
			}
		}
		return;
	}

	const hasTsOrSubdir = entries.some(
		(entry) => entry.isDirectory() || (entry.isFile() && entry.name.endsWith(".ts")),
	);
	if (hasTsOrSubdir && !CONTAINER_DIRS_WITHOUT_BARREL.has(relDir)) {
		const hasIndex = entries.some((entry) => entry.isFile() && entry.name === "index.ts");
		if (!hasIndex) {
			errors.push(`Missing barrel index.ts in directory: ${relDir}`);
		}
	}

	for (const entry of entries) {
		const fullPath = path.join(dirPath, entry.name);
		if (entry.isDirectory()) {
			walkDir(fullPath);
			continue;
		}
		if (!entry.isFile() || !entry.name.endsWith(".ts") || entry.name === "index.ts") {
			continue;
		}

		const relFile = `${relDir}/${entry.name}`;
		if (relDir.startsWith("src/modules/") && entry.name.endsWith(".service.ts")) {
			errors.push(
				`Forbidden *.service.ts inside business module (use Use Cases + Facade): ${relFile}`,
			);
		}

		let matchedRule = false;
		for (const rule of KEBAB_ROLE_RULES) {
			if (rule.dirPattern.test(relDir)) {
				matchedRule = true;
				if (!rule.filePattern.test(entry.name)) {
					errors.push(`File naming violation in ${relFile}: expected ${rule.expected}`);
				}
			}
		}

		if (!matchedRule && !KEBAB_FILE_PATTERN.test(entry.name)) {
			errors.push(`File name must be kebab-case: ${relFile}`);
		}
	}
};

const extractTopLevelArrayItems = (source, arrayKey) => {
	const keyRegex = new RegExp(`${arrayKey}\\s*:\\s*\\[`);
	const match = keyRegex.exec(source);
	if (!match) {
		return null;
	}

	let depth = 0;
	let start = -1;
	let end = -1;
	for (let i = match.index + match[0].length - 1; i < source.length; i++) {
		const ch = source[i];
		if (ch === "[") {
			if (depth === 0) {
				start = i + 1;
			}
			depth++;
		} else if (ch === "]") {
			depth--;
			if (depth === 0) {
				end = i;
				break;
			}
		}
	}

	if (start === -1 || end === -1) {
		return null;
	}

	const raw = source
		.slice(start, end)
		.replace(/\/\/[^\n]*/g, "")
		.replace(/\/\*[\s\S]*?\*\//g, "");

	const items = [];
	let current = "";
	let parenDepth = 0;
	let braceDepth = 0;
	let bracketDepth = 0;

	for (const ch of raw) {
		if (ch === "(") parenDepth++;
		else if (ch === ")") parenDepth--;
		else if (ch === "{") braceDepth++;
		else if (ch === "}") braceDepth--;
		else if (ch === "[") bracketDepth++;
		else if (ch === "]") bracketDepth--;

		if (ch === "," && parenDepth === 0 && braceDepth === 0 && bracketDepth === 0) {
			if (current.trim()) {
				items.push(current.trim());
			}
			current = "";
		} else {
			current += ch;
		}
	}
	if (current.trim()) {
		items.push(current.trim());
	}
	return items;
};

const checkTelegramOrdering = () => {
	const telegramModulePath = path.join(SRC_DIR, "interfaces/telegram/telegram.module.ts");
	if (fs.existsSync(telegramModulePath)) {
		const content = fs.readFileSync(telegramModulePath, "utf8");
		const imports = extractTopLevelArrayItems(content, "imports");
		if (!imports || imports[imports.length - 1] !== "TelegramReminderModule") {
			errors.push(
				`TelegramReminderModule must be the LAST item in imports of src/interfaces/telegram/telegram.module.ts (found: ${imports?.at(-1) ?? "none"})`,
			);
		}
	}

	const reminderModulePath = path.join(
		SRC_DIR,
		"interfaces/telegram/features/reminder/telegram-reminder.module.ts",
	);
	if (fs.existsSync(reminderModulePath)) {
		const content = fs.readFileSync(reminderModulePath, "utf8");
		const providers = extractTopLevelArrayItems(content, "providers");
		if (!providers || providers[providers.length - 1] !== "ChatMessageHandler") {
			errors.push(
				`ChatMessageHandler must be the LAST item in providers of src/interfaces/telegram/features/reminder/telegram-reminder.module.ts (found: ${providers?.at(-1) ?? "none"})`,
			);
		}
	}
};

walkDir(SRC_DIR);
checkTelegramOrdering();

if (errors.length > 0) {
	console.error(`Structure check failed (${errors.length} issue${errors.length === 1 ? "" : "s"}):`);
	for (const err of errors) {
		console.error(`  - ${err}`);
	}
	process.exit(1);
}

console.log("Structure check passed.");
