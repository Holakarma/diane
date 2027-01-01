/** @type {import("dependency-cruiser").IConfiguration} */
module.exports = {
	forbidden: [
		{
			name: "no-circular",
			comment: "Circular dependencies between modules or files are strictly forbidden.",
			severity: "error",
			from: {
				path: "^src/",
			},
			to: {
				circular: true,
			},
		},
		{
			name: "no-deep-module-import-from-outside",
			comment:
				"Code outside src/modules/ must import business modules strictly through their Public API (@/modules/<feature>).",
			severity: "error",
			from: {
				path: "^src/",
				pathNot: "^src/modules/",
			},
			to: {
				path: "^src/modules/[^/]+/.+",
				pathNot: "^src/modules/[^/]+/index\\.ts$",
			},
		},
		{
			name: "no-deep-module-import-across-modules",
			comment:
				"Cross-module imports must go strictly through the target module Public API (@/modules/<feature>).",
			severity: "error",
			from: {
				path: "^src/modules/([^/]+)/",
			},
			to: {
				path: "^src/modules/[^/]+/.+",
				pathNot: ["^src/modules/$1/", "^src/modules/[^/]+/index\\.ts$"],
			},
		},
		{
			name: "domain-is-pure",
			comment:
				"Domain layer must have zero imports from NestJS, Prisma, external SDKs, Telegraf, application, or infrastructure.",
			severity: "error",
			from: {
				path: "^src/modules/[^/]+/domain/",
			},
			to: {
				path: "(^generated/prisma|^src/infrastructure/|^src/interfaces/|^src/modules/[^/]+/(application|infrastructure)/|node_modules/(@nestjs|telegraf|nestjs-telegraf|@google/genai|@aws-sdk|@prisma))",
			},
		},
		{
			name: "application-no-infrastructure-or-sdk",
			comment:
				"Application layer must depend on domain ports, not infrastructure implementations, Prisma, or external SDKs.",
			severity: "error",
			from: {
				path: "^src/modules/[^/]+/application/",
			},
			to: {
				path: "(^generated/prisma|^src/infrastructure/|^src/modules/[^/]+/infrastructure/|node_modules/(@google/genai|@aws-sdk|@prisma|telegraf|nestjs-telegraf))",
			},
		},
		{
			name: "prisma-only-in-persistence",
			comment:
				"Direct Prisma client/service imports are allowed only inside infrastructure/persistence/ repositories and infrastructure/database/prisma/.",
			severity: "error",
			from: {
				path: "^src/",
				pathNot: [
					"^src/infrastructure/database/prisma/",
					"^src/infrastructure/index\\.ts$",
					"^src/modules/[^/]+/infrastructure/persistence/",
				],
			},
			to: {
				path: "(^generated/prisma|^src/infrastructure/database/prisma/prisma\\.service\\.ts$)",
			},
		},
		{
			name: "sdk-only-in-gateways",
			comment:
				"External SDKs (@google/genai, @aws-sdk/*) must stay isolated inside infrastructure/gateways/ adapters.",
			severity: "error",
			from: {
				path: "^src/",
				pathNot: "^src/modules/[^/]+/infrastructure/gateways/",
			},
			to: {
				path: "node_modules/(@google/genai|@aws-sdk)",
			},
		},
		{
			name: "shared-is-isolated",
			comment:
				"src/shared/ must not depend on modules, interfaces, infrastructure, or generated Prisma code.",
			severity: "error",
			from: {
				path: "^src/shared/",
			},
			to: {
				path: "(^src/(modules|interfaces|infrastructure)/|^generated/prisma)",
			},
		},
		{
			name: "modules-no-transport",
			comment:
				"Business modules must never import Telegram transport layer or telegraf packages.",
			severity: "error",
			from: {
				path: "^src/modules/",
			},
			to: {
				path: "(^src/interfaces/|node_modules/(telegraf|nestjs-telegraf))",
			},
		},
		{
			name: "no-deep-shared-import",
			comment: "External code must import shared kernel strictly through @/shared.",
			severity: "error",
			from: {
				path: "^src/",
				pathNot: "^src/shared/",
			},
			to: {
				path: "^src/shared/.+",
				pathNot: "^src/shared/index\\.ts$",
			},
		},
		{
			name: "no-deep-infrastructure-import",
			comment:
				"External code must import shared infrastructure strictly through @/infrastructure.",
			severity: "error",
			from: {
				path: "^src/",
				pathNot: "^src/infrastructure/",
			},
			to: {
				path: "^src/infrastructure/.+",
				pathNot: "^src/infrastructure/index\\.ts$",
			},
		},
	],
	options: {
		doNotFollow: {
			path: "node_modules",
		},
		tsPreCompilationDeps: true,
		tsConfig: {
			fileName: "tsconfig.json",
		},
		enhancedResolveOptions: {
			exportsFields: ["exports"],
			conditionNames: ["import", "require", "node", "default"],
		},
		reporterOptions: {
			text: {
				highlightFocused: true,
			},
		},
	},
};
