/** @import { IConfiguration, IForbiddenRuleType } from "dependency-cruiser" */

/** @type {IForbiddenRuleType[]} */
const commonRules = [
	{
		name: "no-circular",
		severity: "error",
		comment: "Import cycle.",
		from: {},
		to: { circular: true },
	},
	{
		name: "no-unresolvable",
		severity: "error",
		comment: "Import does not resolve.",
		from: {},
		to: { couldNotResolve: true },
	},
];

/**
 * @param {string} tsConfig
 * @param {string[]} doNotFollow
 * @returns {NonNullable<IConfiguration["options"]>}
 */
function commonOptions(tsConfig, doNotFollow = []) {
	return {
		tsConfig: { fileName: tsConfig },
		tsPreCompilationDeps: true,
		doNotFollow: { path: ["node_modules", "^[.][.]/", ...doNotFollow] },
		enhancedResolveOptions: {
			exportsFields: ["exports"],
			conditionNames: ["types", "import", "default"],
		},
	};
}

const HTTP_LAYER = "^src/(app[.]ts$|.+[.](routes|model|plugin)[.]ts$)";

/** @param {string} path */
function escapeRegExp(path) {
	return path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * @param {{ publicModules?: string[] }} [settings] Files under `src/modules/` that other modules may import, e.g. `auth/auth.plugin.ts`.
 * @returns {IConfiguration}
 */
export function api({ publicModules = [] } = {}) {
	return {
		forbidden: [
			...commonRules,
			{
				name: "routes-only-from-app",
				severity: "error",
				comment: "Route files are mounted by `src/app.ts` only.",
				from: { pathNot: "^src/app[.]ts$" },
				to: { path: "^src/.+[.]routes[.]ts$" },
			},
			{
				name: "http-layer-no-prisma",
				severity: "error",
				comment: "The HTTP layer goes through a service, never straight to Prisma.",
				from: { path: HTTP_LAYER },
				to: { path: "^src/prisma/" },
			},
			{
				name: "elysia-only-in-http-layer",
				severity: "error",
				comment: "Elysia is reserved for the HTTP layer (`src/app.ts`, `*.routes.ts`, `*.model.ts`, `*.plugin.ts`): move the need up to the route, or expose a plain function the route calls.",
				from: { path: "^src/", pathNot: HTTP_LAYER },
				to: { path: "(^|/)node_modules/(elysia|@elysiajs/[^/]+)/" },
			},
			{
				name: "module-public-api",
				severity: "error",
				comment: "A module reaches another one only through the files listed in `publicModules`.",
				from: { path: "^src/modules/([^/]+)/" },
				to: {
					path: "^src/modules/([^/]+)/",
					pathNot: ["^src/modules/$1/", ...publicModules.map((file) => `^src/modules/${escapeRegExp(file)}$`)],
				},
			},
			{
				name: "shared-layers-know-nothing",
				severity: "error",
				comment: "`lib/`, `config/` and `prisma/` sit below the modules.",
				from: { path: "^src/(lib|config|prisma)/" },
				to: { path: "^src/modules/" },
			},
			{
				name: "no-test-file-in-src",
				severity: "error",
				comment: "Test files live in `tests/`, not in `src/`.",
				from: { path: "^src/.+[.]test[.]ts$" },
				to: {},
			},
			{
				name: "no-test-code-in-prod",
				severity: "error",
				comment: "Production code never imports from `tests/`.",
				from: {},
				to: { path: "^tests/" },
			},
		],
		options: commonOptions("tsconfig.json", ["^src/prisma/[^/]+/"]),
	};
}

/** @returns {IConfiguration} */
export function web() {
	return {
		forbidden: [
			...commonRules,
			{
				name: "lib-below-ui",
				severity: "error",
				comment: "`lib/` holds logic that components and pages build on, so it never imports them.",
				from: { path: "^src/lib/" },
				to: { path: "^src/(components|pages)/" },
			},
			{
				name: "components-below-pages",
				severity: "error",
				comment: "Components are shared by pages, so they never import a page.",
				from: { path: "^src/components/" },
				to: { path: "^src/pages/" },
			},
		],
		options: commonOptions("tsconfig.app.json"),
	};
}
