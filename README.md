# id_toolbox

Outillage de dev partagé par les projets TypeScript d'iDStudio : ressources FiveM, sites React (Vite, Next.js) et serveurs Bun (Elysia, NestJS). Une seule source pour la config Biome, les tsconfig, le build FiveM et les workflows CI. Ce n'est pas une ressource FiveM : le package ne sert qu'au dev et au build.

## Quoi utiliser

| Projet                  | tsconfig                               | Biome           | Build         |
| ----------------------- | -------------------------------------- | --------------- | ------------- |
| Ressource FiveM         | `fivem-server`, `fivem-client`         | `base`          | `fivem-build` |
| UI NUI FiveM (Vite)     | `fivem-nui` + `bun` (`vite.config.ts`) | `base`          | `vite build`  |
| Serveur Bun / Elysia    | `bun`                                  | `base`          | Bun           |
| Serveur NestJS sous Bun | `nest`                                 | `base` + `nest` | Bun           |
| Bot Discord (id_node)   | `bot`                                  | `base` + `bot`  | Bun           |
| Site Vite + React       | `web` (src) + `bun` (`vite.config.ts`) | `base`          | `vite build`  |
| Site Next.js            | `web`                                  | `base`          | `next build`  |
| Bibliothèque publiée    | celui du projet + `declarations`       | `base`          | Bun + `tsc`   |

## Installation

```json
"devDependencies": {
	"@biomejs/biome": "^2.6.12",
	"@types/bun": "^1.5.0",
	"id_toolbox": "github:iDStudi0/id_toolbox#v4.0.1"
}
```

`@biomejs/biome` (≥ 2.6.12, comme la peerDependency) reste une dépendance de chaque projet. `@types/bun` aussi, sauf pour un site Next.js : les presets `bun`, `nest` et `bot` déclarent `"types": ["bun"]` (globales Bun et Node, `bun:test`). Un projet qui définit son propre `types` remplace cette liste et doit y remettre `"bun"`.

`typescript` n'est pas nécessaire au typecheck : `bun check` est intégré à Bun. Un projet ne l'ajoute (`"typescript": "^7.1.2"`) que si un de ses outils s'en sert :

- `next build`, pour un site Next.js ;
- `tsc`, pour les déclarations d'une bibliothèque publiée ;
- dependency-cruiser, pour les [règles de structure](#règles-de-structure).

`biome.json`, identique partout sauf NestJS :

```json
{
	"$schema": "./node_modules/@biomejs/biome/configuration_schema.json",
	"extends": ["id_toolbox/configs/base"]
}
```

Scripts communs :

```json
"typecheck": "bun check",
"quality": "biome ci .",
"quality:fix": "biome check --write ."
```

`quality` vérifie sans rien écrire (lint, format et tri des imports, comme en CI), `quality:fix` corrige ce qui peut l'être. Les tests passent par `bun test`, sans script, sauf dans un monorepo.

Dans un monorepo, chaque workspace déclare son `typecheck` (`bun check`) et, s'il a des tests, son `tests` (`bun test` ou `vitest run`). La racine les lance tous :

```json
"typecheck": "bun check && bun run --filter '*' typecheck",
"tests": "bun run --filter '*' tests"
```

`bun check` couvre ici le tsconfig de la racine, souvent limité à `scripts/` : seul, il ignorerait les workspaces. Sans tsconfig à la racine, il échoue : ne garder que la partie `--filter`. `--filter '*'` ne relance pas la racine et saute les workspaces sans ce script.

## Règles communes

- **tsconfig** : étendre par chemin, `./node_modules/id_toolbox/tsconfig/<preset>.json`, jamais par nom de package. Bun ignore sans erreur un `extends` comme `id_toolbox/tsconfig/…` et perdrait par exemple les décorateurs de `nest`. Au runtime, Bun ne suit pas non plus un `extends` enchaîné à l'intérieur de `node_modules` : un preset qui a besoin d'options au runtime (décorateurs) les déclare lui-même au lieu de les hériter.
- **Décorateurs en production** : un projet `nest` ou `bot` dont l'image exécute les sources (`bun run src/index.ts`) redéclare `experimentalDecorators` et `emitDecoratorMetadata` dans son propre `tsconfig.json`. `bun install --production` n'installe pas `id_toolbox`, une devDependency : l'`extends` pointe alors vers un fichier absent, que Bun ignore sans erreur. Sans ces deux lignes, l'injection de dépendances marche en local et casse dans l'image. Un bundle produit par `bun build` dans une étape qui a les devDependencies n'est pas concerné.
- **`types` et `paths`** restent dans le projet : ils dépendent de ses paquets et de son arborescence.
- **Noms de scripts** : pas de script `check`, `fmt`, `lint`, `compile`, `test` ni `ci`, y compris dans les workspaces d'un monorepo. Un script `check`, `fmt`, `lint` ou `compile` remplace en silence la commande Bun du même nom (`bun check` lancerait Biome au lieu du typecheck), et `bun test` ou `bun ci` ignorent le leur : `bun test` dans un workspace Vitest lancerait le mauvais runner, d'où le nom `tests`. Pas de `quality:format` non plus, `quality:fix` formate déjà. `build` reste, car Vite, Next et les plateformes de déploiement l'attendent, mais `bun build` lance le bundler de Bun : les scripts se lancent toujours avec `bun run <script>`.

## Par type de projet

### Ressource FiveM

En plus des dépendances communes : `@citizenfx/server` et/ou `@citizenfx/client`.

`tsconfig.json` :

```json
{
	"extends": "./node_modules/id_toolbox/tsconfig/fivem-server.json",
	"compilerOptions": {
		"types": ["node", "bun", "@citizenfx/server"],
		"paths": {
			"@/*": ["./src/*"]
		}
	},
	"include": ["src/**/*", "scripts/**/*", "tests/**/*"]
}
```

Scripts :

```json
"build:fast": "fivem-build",
"build": "bun run typecheck && bun run build:fast"
```

`fivem-build` bundle `src/index.ts` vers `dist/build.js` (CJS minifié, enveloppé dans une IIFE), depuis le dossier courant. Options :

- `--side server|client` (défaut `server`) : `server` cible Node, `client` cible le V8 nu du client FiveM (pas de `require` ni de built-ins Node). `@citizenfx/<side>` est toujours externe.
- `--entry` et `--outfile` changent l'entrée et la sortie, relatives au dossier courant.
- `--external a,b` ajoute des externes, par exemple `fivem-build --external bufferutil,utf-8-validate` pour `ws`.

Une ressource avec les deux côtés a un tsconfig par côté (les globales `@citizenfx/server` et `@citizenfx/client` se contredisent) et deux builds :

```json
"build:fast": "fivem-build --entry src/server/index.ts --outfile dist/server.js && fivem-build --side client --entry src/client/index.ts --outfile dist/client.js"
```

Le tsconfig client étend `fivem-client.json` avec `"types": ["@citizenfx/client"]`.

`fivem-server` suppose Node 22 : le `fxmanifest.lua` doit déclarer `node_version '22'`, sinon FXServer lance Node 16. `fivem-client` vise le V8 9.3 du client : API jusqu'à ES2022, syntaxe ES2021 (les blocs `static {}` de classe n'existent pas encore).

### UI NUI FiveM

Comme un site Vite + React, avec `fivem-nui.json` à la place de `web.json` dans `tsconfig.app.json`.

### Serveur Bun / Elysia

`tsconfig.json` :

```json
{
	"extends": "./node_modules/id_toolbox/tsconfig/bun.json",
	"compilerOptions": {
		"paths": {
			"@/*": ["./src/*"]
		}
	},
	"include": ["src/**/*", "tests/**/*"]
}
```

### Serveur NestJS sous Bun

`tsconfig.json` : comme Elysia, avec `nest.json` à la place de `bun.json`, et les décorateurs redéclarés si l'image exécute les sources (voir [Règles communes](#règles-communes)).

`biome.json` :

```json
{
	"$schema": "./node_modules/@biomejs/biome/configuration_schema.json",
	"extends": ["id_toolbox/configs/base", "id_toolbox/configs/nest"]
}
```

`configs/nest` coupe deux règles qui cassent ou gênent NestJS. `useImportType` transformerait les imports injectés en `import type` : la metadata disparaît et l'injection de dépendances casse. `noUnusedFunctionParameters` signale à tort les paramètres décorés (`@Inject() private readonly x`). TypeScript couvre déjà les deux cas, avec `verbatimModuleSyntax` et `noUnusedParameters`. Il active aussi `unsafeParameterDecoratorsEnabled`, sans lequel Biome ne sait pas lire un décorateur de paramètre.

### Bot Discord (id_node)

`tsconfig.json` : les décorateurs sont redéclarés exprès, car l'image d'un bot exécute les sources sans `id_toolbox` (voir [Règles communes](#règles-communes)).

```json
{
	"extends": "./node_modules/id_toolbox/tsconfig/bot.json",
	"compilerOptions": {
		"experimentalDecorators": true,
		"emitDecoratorMetadata": true,
		"paths": {
			"@/*": ["./src/*"]
		}
	},
	"include": ["src/**/*", "tests/**/*"]
}
```

`biome.json` :

```json
{
	"$schema": "./node_modules/@biomejs/biome/configuration_schema.json",
	"extends": ["id_toolbox/configs/base", "id_toolbox/configs/bot"]
}
```

`configs/bot` reprend de `nest` ce qui tient aux décorateurs : `useImportType` coupée et `unsafeParameterDecoratorsEnabled`. Il garde `noUnusedFunctionParameters`.

### Bibliothèque publiée

Une bibliothèque publiée sur GitHub Packages build son JS avec `bun build`, puis ses déclarations avec `tsc -p tsconfig.build.json`. `tsconfig.build.json` étend le tsconfig du projet et `declarations` :

```json
{
	"extends": ["./tsconfig.json", "./node_modules/id_toolbox/tsconfig/declarations.json"],
	"compilerOptions": {
		"rootDir": "./src",
		"outDir": "./dist"
	},
	"include": ["src"],
	"exclude": ["src/**/*.test.ts"]
}
```

`declarations` n'émet que les `.d.ts` et interdit les imports en `.ts`, qui resteraient tels quels dans les déclarations publiées. `rootDir`, `outDir` et `include` restent dans le projet : un chemin relatif se lit depuis le fichier qui le déclare. Pas de `declarationMap` tant que le package ne publie pas `src/`, sinon les maps pointent dans le vide.

### Site Vite + React

Deux contextes : le code navigateur (`web`) et `vite.config.ts`, exécuté par Bun ou Node (`bun`).

`tsconfig.json` :

```json
{
	"files": [],
	"references": [{ "path": "./tsconfig.app.json" }, { "path": "./tsconfig.node.json" }]
}
```

`tsconfig.app.json` :

```json
{
	"extends": "./node_modules/id_toolbox/tsconfig/web.json",
	"compilerOptions": {
		"types": ["vite/client"],
		"paths": {
			"@/*": ["./src/*"]
		}
	},
	"include": ["src"]
}
```

`tsconfig.node.json` :

```json
{
	"extends": "./node_modules/id_toolbox/tsconfig/bun.json",
	"include": ["vite.config.ts"]
}
```

Scripts : `bun check` voit que `tsconfig.json` n'a pas de fichiers et vérifie les projets référencés, comme `tsc -b`.

```json
"build": "bun run typecheck && vite build"
```

#### Serveur de dev

`id_toolbox/vite/index.mjs` donne deux briques pour `vite.config.ts` :

```ts
import { apiProxy, devHttps } from "id_toolbox/vite/index.mjs";

export default defineConfig(({ command }) => ({
	plugins: [react(), tailwindcss()],
	server: {
		port: 4200,
		strictPort: true,
		https: devHttps(command),
		proxy: apiProxy("http://localhost:4201"),
	},
}));
```

- `apiProxy(target)` envoie `/api/*` à l'API sans le préfixe, avec les en-têtes `X-Forwarded-*` et les WebSockets, comme le nginx de production : front et API partagent l'origine, donc le cookie de session.
- `devHttps(command)` sert `vite` et `vite preview` en HTTPS avec les certificats de `.certs/`, à la racine du repo (le dossier du `bun.lock`), et ne fait rien au build. Sans certificats, Vite refuse de démarrer : les cookies `__Host-` d'id_session exigent HTTPS.

Les certificats viennent de `dev-certs`, qui demande [mkcert](https://github.com/FiloSottile/mkcert). Script du `package.json` racine, avec `.certs/` dans le `.gitignore` :

```json
"certs": "dev-certs"
```

`bun run certs` installe l'autorité locale de mkcert (une fois par machine), puis écrit `.certs/localhost.pem` et `.certs/localhost-key.pem` pour `localhost`, `127.0.0.1` et `::1`.

#### Image nginx

`id_toolbox/nginx/security-headers.conf` pose les en-têtes de sécurité communs : `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`. HSTS n'y est pas : le reverse proxy de l'hôte le pose déjà, et un second en-tête ferait doublon. Il active aussi `add_header_inherit merge` (nginx ≥ 1.29.3) : un `add_header` dans une `location`, comme un `Cache-Control`, s'ajoute à ceux du `server` au lieu de les effacer. La CSP, propre à chaque site, reste dans son `nginx.conf`.

L'étape nginx du Dockerfile le copie depuis l'étape qui a installé les dépendances :

```dockerfile
COPY --from=web-build /app/node_modules/id_toolbox/nginx/security-headers.conf /etc/nginx/security-headers.conf
```

Et `nginx.conf` l'inclut dans le bloc `server` :

```nginx
server {
    include /etc/nginx/security-headers.conf;
    add_header Content-Security-Policy "default-src 'self'; …" always;
}
```

### Site Next.js

`tsconfig.json` :

```json
{
	"extends": "./node_modules/id_toolbox/tsconfig/web.json",
	"compilerOptions": {
		"plugins": [{ "name": "next" }],
		"paths": {
			"@/*": ["./src/*"]
		}
	},
	"include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
	"exclude": ["node_modules"]
}
```

Au premier `next dev`, Next peut ajouter des options ou des entrées d'`include` dans ce fichier : c'est attendu, garde-les.

## Couverture des tests

`bun test --coverage` ne compte que les fichiers importés par un test : un fichier jamais importé n'apparaît pas et ne fait pas baisser le total. `coverageGuard` ajoute un test qui importe tout `src/**/*.ts` (hors `.d.ts` et `.test.ts`), à placer dans `tests/coverage-guard.test.ts` :

```ts
import { coverageGuard } from "id_toolbox/testing/coverage-guard";

coverageGuard([/^src\/index\.ts$/, /^src\/prisma\//]);
```

Les motifs en argument excluent les fichiers qu'on ne peut pas importer sans effet de bord (point d'entrée qui démarre le serveur, client Prisma généré). Avec un seuil dans `bunfig.toml` :

```toml
[test]
coverage = true
coverageSkipTestFiles = true
coverageReporter = ["text", "lcov"]
coveragePathIgnorePatterns = ["../**"]
coverageThreshold = { lines = 1.0, functions = 1.0 }
```

## Règles de structure

`id_toolbox/dependency-cruiser/index.mjs` donne deux configs [dependency-cruiser](https://github.com/sverweij/dependency-cruiser) pour un site Elysia + Vite : `api()` pour l'API, `web()` pour le front. Le projet installe `dependency-cruiser` (≥ 18.9.0, peerDependency optionnelle) et `typescript` ≥ 7.1 : avec TypeScript 7.0, dependency-cruiser ne lit pas les sources et passe quand même, avec un graphe incomplet et le seul avertissement `missing-tsc-transpiler`.

Chaque workspace lance sa config depuis son dossier : les règles partent de `src/` et `tests/`, et l'alias `@/` vient de son tsconfig (`tsconfig.json` pour l'API, `tsconfig.app.json` pour le front).

`apps/api/.dependency-cruiser.mjs` :

```js
import { api } from "id_toolbox/dependency-cruiser/index.mjs";

export default api({
	publicModules: ["auth/auth.plugin.ts", "content/content.service.ts"],
});
```

`apps/web/.dependency-cruiser.mjs` :

```js
import { web } from "id_toolbox/dependency-cruiser/index.mjs";

export default web();
```

Scripts, dans chaque workspace puis à la racine (qui ne se relance pas elle-même et saute les workspaces sans ce script) :

```json
"check:structure": "depcruise src --config .dependency-cruiser.mjs --output-type err"
```

```json
"check:structure": "bun run --filter '*' check:structure"
```

Les deux configs interdisent les cycles (`no-circular`) et les imports non résolus (`no-unresolvable`). `api()` ajoute :

- `routes-only-from-app` : seul `src/app.ts` importe les `*.routes.ts` ;
- `http-layer-no-prisma` : `src/app.ts` et les `*.routes.ts`, `*.model.ts` et `*.plugin.ts` passent par un service, jamais par `src/prisma/` ;
- `elysia-only-in-http-layer` : `elysia` et `@elysiajs/*` ne s'importent que dans ces mêmes fichiers ;
- `module-public-api` : un module de `src/modules/<nom>/` n'en importe un autre que par les fichiers de `publicModules`, en chemins depuis `src/modules/` ;
- `shared-layers-know-nothing` : `src/lib/`, `src/config/` et `src/prisma/` n'importent pas les modules ;
- `no-test-file-in-src` et `no-test-code-in-prod` : les tests vivent dans `tests/`, et `src/` ne les importe jamais.

`web()` ajoute `lib-below-ui` (`src/lib/` n'importe ni `components/` ni `pages/`) et `components-below-pages`.

Les `import type` comptent. Le parcours s'arrête à `node_modules`, aux clients Prisma générés (`src/prisma/<nom>/`) et à ce qui sort du workspace (`../`), que chaque workspace vérifie de son côté. Le résultat est un objet de config ordinaire : un projet y ajoute ses propres règles dans `forbidden` avant de l'exporter. Une API NestJS n'a ni `app.ts` ni `*.routes.ts` et garde sa propre config.

## Ce que la config impose

Les presets tsconfig, tous construits sur `tsconfig/base.json` :

| Preset         | Environnement                       | `lib`                     | En plus                       |
| -------------- | ----------------------------------- | ------------------------- | ----------------------------- |
| `fivem-server` | FXServer, `node_version '22'`       | ES2024                    |                               |
| `fivem-client` | client FiveM, V8 9.3 sans Node      | ES2022                    |                               |
| `fivem-nui`    | CEF de FiveM, Chromium 144          | ES2025, DOM, DOM.Iterable | `web`                         |
| `bun`          | Bun 1.5                             | ESNext                    | `types: ["bun"]`              |
| `nest`         | Bun 1.5                             | ESNext                    | décorateurs legacy + metadata |
| `bot`          | Bun 1.5                             | ESNext                    | `nest` + `exactOptional…`     |
| `web`          | navigateurs (cible Vite par défaut) | ES2023, DOM, DOM.Iterable | `jsx: react-jsx`              |

`web` s'arrête à ES2023 car ni Vite ni Next ne polyfillent : `Object.groupBy` (ES2024) casserait sur Safari 16. `fivem-nui` n'a pas cette contrainte : le NUI ne tourne que dans le Chromium embarqué par FiveM (`vendor/cef/cef_build_name.txt` dans citizenfx/fivem), indépendant du V8 des scripts client.

`bot` reprend les décorateurs de `nest` et ajoute `exactOptionalPropertyTypes` (une propriété optionnelle n'accepte pas `undefined` explicite).

TypeScript (`base.json`) :

- `strict`, `noUnusedLocals`, `noUnusedParameters`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, code inatteignable en erreur.
- `noUncheckedIndexedAccess` : `arr[i]` et `record[key]` sont typés `T | undefined`.
- `noPropertyAccessFromIndexSignature` : une clé non déclarée s'écrit `record["key"]`, pas `record.key` (ex. `process.env["FOO"]`).
- `noImplicitOverride` : le mot-clé `override` est obligatoire quand une méthode redéfinit celle d'un parent.
- `noUncheckedSideEffectImports` : un import sans nom (`import "./styles.css"`) doit se résoudre, une faute dans le chemin est une erreur.
- `verbatimModuleSyntax` : un import utilisé seulement comme type s'écrit `import type`.
- `allowImportingTsExtensions` : les imports peuvent finir en `.ts`.
- `noEmit` : TypeScript ne fait que vérifier, ce sont Bun, Vite ou Next qui buildent.

Biome (`configs/base`) :

- Indentation en tabulations (largeur 4), lignes de 200 caractères, YAML en 2 espaces.
- Imports triés automatiquement.
- Syntaxe Tailwind (`@theme`, `@apply`…) acceptée dans le CSS.
- `.gitignore` respecté, `dist/` ignoré.
- `useLiteralKeys` coupée : elle réécrirait `record["key"]` en `record.key`, ce que refuse `noPropertyAccessFromIndexSignature`.
- `noNonNullAssertion` en erreur : `x!` fait taire `noUncheckedIndexedAccess` sans rien vérifier à l'exécution. On traite le `undefined` (`?? défaut`, `if (!x) throw …`). Son correctif (`?.` à la place de `!`) change le comportement, donc `quality:fix` ne l'applique pas : il faut `--unsafe`, et relire chaque cas.
- `noExplicitAny` en erreur : un `any` coupe le typage de tout ce qui en dérive. On passe par `unknown` et un narrowing, un générique ou un parsing Zod.
- Les règles React et Next s'activent toutes seules quand ces dépendances sont dans le `package.json`.

## CI

Workflows réutilisables et action, épinglés par SHA sur le commit du tag de la devDependency, la version en commentaire (`@<sha> # vX.Y.Z`). Dans les exemples, `<sha>` est à remplacer par le commit du tag (`git rev-parse vX.Y.Z^{commit}` dans un clone du toolbox) :

- `checks.yml` : installe Bun (`.bun-version`) et les dépendances, vérifie que `packageManager` (`bun@<version>`) et `engines.bun` du `package.json` racine, s'ils sont présents, s'accordent avec `.bun-version`, puis lance les étapes activées. `quality`, `typecheck` et `test` (`bun test --pass-with-no-tests`) sont actives par défaut, `build` (`bun run build`) non. `test-reports: true` ajoute la couverture lcov et un rapport JUnit, publiés en artifact. `test-script: true` lance `bun run tests` à la place, pour un monorepo où chaque workspace a ses propres tests (`test-reports` ne s'applique alors pas). `runner-labels` (JSON, `["ubuntu-slim"]` par défaut : 1 vCPU, ~5 Go de RAM, sans Docker) choisit le runner : un projet lourd (gros `next build`, Docker dans les tests) passe `'["ubuntu-latest"]'`.
- `github-release.yml` : vérifie que le tag correspond à la version du `package.json`, ou du `Cargo.toml` à défaut, et crée la release GitHub avec des notes générées, en prerelease pour un tag `-xxx`. `runner-labels` (JSON) pour un runner self-hosted, qui doit avoir `gh`. Dans un monorepo, `package-dir` désigne le dossier du manifeste et `tag-prefix` (`v` par défaut) le préfixe du tag, par exemple `id_session-v`.
- `publish-package.yml` : vérifie le tag, build (`build: false` pour sauter) et publie sur GitHub Packages, sous le dist-tag `next` pour une version `-xxx`. Mêmes `package-dir` et `tag-prefix` que `github-release.yml` : l'install reste à la racine, le build et la publication se font dans `package-dir`.
- `workflows-lint.yml` : actionlint et zizmor sur les workflows du projet, et `gh actions-lock --verify` si le projet a un `.github/workflows/actions.lock`. Il lit la config du projet : `.github/zizmor.yml` et, avec des runners self-hosted, `.github/actionlint.yaml` pour déclarer leurs labels. Si les workflows utilisent des actions de dépôts privés de l'org, zizmor et `gh actions-lock` ne peuvent pas les lire avec le `github.token` : passer `private-repositories` (liste séparée par des virgules), l'input `app-client-id` et le secret `app-private-key` d'une GitHub App installée sur ces dépôts.
- `bake-push.yml` : construit et pousse les images d'un projet Docker avec `docker buildx bake --push`. Le checkout lit les submodules privés avec un token de GitHub App (`app-client-id`, `token-repositories`, secret `app-private-key`). Le fichier bake (`bake-file`, `docker/docker-bake.hcl` par défaut) porte les cibles et les tags, et lit dans l'environnement `OWNER` (propriétaire du dépôt, à passer par `lower()` pour ghcr), `TAG` (SHA du commit) et `BUN_VERSION` (`.bun-version`, obligatoire). `NPM_TOKEN` (le `GITHUB_TOKEN`) est disponible pour un secret BuildKit. Le job tourne dans l'environnement `environment` (`production` par défaut). Les tags poussés sont listés dans le résumé du job.
- `ghcr-prune.yml` : supprime les vieilles versions des packages ghcr `packages` en gardant les `keep-n-tagged` (10 par défaut) dernières taguées, la limite d'un rollback par SHA. `cache-packages` vide les versions non taguées d'un cache de build registry. `dry-run: true` pour tester.
- `.github/actions/fivem-version-check` : vérifie que le tag, le `package.json` et le `fxmanifest.lua` d'une ressource déclarent la même version (`fxmanifest.lua` seul pour une ressource sans `package.json`). `path` pointe une ressource hors de la racine, `prefix` change le préfixe du tag (`v` par défaut), l'output `version` donne la version validée.

Les `permissions` du job appelant plafonnent celles du workflow appelé : chaque exemple ci-dessous donne le minimum nécessaire.

### GitHub Packages

Les workflows s'authentifient avec le `GITHUB_TOKEN`, déclaré pour le scope `@idstudi0` via les `registries` de `setup-bun`. Le `.npmrc` du projet déclare le même scope pour l'install en local :

```
@idstudi0:registry=https://npm.pkg.github.com
```

Chaque package privé `@idstudi0` doit donner l'accès en lecture aux repos qui l'installent (_Package settings → Manage Actions access_).

### Exemples

`.github/workflows/ci.yml` :

```yaml
name: CI

on:
  pull_request:
    types: [opened, synchronize, reopened, ready_for_review]
  workflow_dispatch:

concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true

jobs:
  checks:
    if: ${{ !github.event.pull_request.draft }}
    uses: iDStudi0/id_toolbox/.github/workflows/checks.yml@<sha> # v4.0.1
    permissions:
      contents: read
      packages: read
    with:
      build: true
```

Les PR en brouillon ne lancent pas la CI : elle part au passage en _Ready for review_.

`.github/workflows/workflows-lint.yml`, dans un workflow à part pour ne payer une minute que quand `.github/` change, plus un passage par semaine pour les nouvelles alertes de zizmor et les tags déplacés dans `actions.lock` :

```yaml
name: Workflows lint

on:
  pull_request:
    branches: [main]
    paths:
      - ".github/**"
  schedule:
    - cron: "0 6 * * 1"
  workflow_dispatch:

concurrency:
  group: workflows-lint-${{ github.ref }}
  cancel-in-progress: true

jobs:
  workflows-lint:
    uses: iDStudi0/id_toolbox/.github/workflows/workflows-lint.yml@<sha> # v4.0.1
    permissions:
      contents: read
```

Ne pas le rendre obligatoire dans la protection de branche : sans changement dans `.github/`, il ne se lance pas et la PR resterait en attente.

`.github/workflows/release.yml` :

```yaml
name: Release

on:
  push:
    tags:
      - "v*"

concurrency:
  group: release
  cancel-in-progress: false

jobs:
  checks:
    uses: iDStudi0/id_toolbox/.github/workflows/checks.yml@<sha> # v4.0.1
    permissions:
      contents: read
      packages: read

  release:
    needs: checks
    uses: iDStudi0/id_toolbox/.github/workflows/github-release.yml@<sha> # v4.0.1
    permissions:
      contents: write
```

Une lib publiée sur GitHub Packages insère la publication entre les deux :

```yaml
jobs:
  checks:
    uses: iDStudi0/id_toolbox/.github/workflows/checks.yml@<sha> # v4.0.1
    permissions:
      contents: read
      packages: read
    with:
      build: true

  publish:
    needs: checks
    uses: iDStudi0/id_toolbox/.github/workflows/publish-package.yml@<sha> # v4.0.1
    permissions:
      contents: read
      packages: write

  release:
    needs: publish
    uses: iDStudi0/id_toolbox/.github/workflows/github-release.yml@<sha> # v4.0.1
    permissions:
      contents: write
```

Une ressource FiveM vérifie sa version dans son propre job de release :

```yaml
- uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
  with:
    persist-credentials: false

- uses: iDStudi0/id_toolbox/.github/actions/fivem-version-check@<sha> # v4.0.1
  with:
    tag: ${{ github.ref_name }}
```

Un projet Docker déployé sur un runner self-hosted construit ses images, déploie, puis nettoie ghcr :

```yaml
jobs:
  build:
    uses: iDStudi0/id_toolbox/.github/workflows/bake-push.yml@<sha> # v4.0.1
    permissions:
      contents: read
      packages: write
    with:
      app-client-id: ${{ vars.GH_APP_DEPLOYMENT_CLIENT_ID }}
      token-repositories: |
        my_app
        my-prisma-database
    secrets:
      app-private-key: ${{ secrets.GH_APP_DEPLOYMENT_PRIVATE_KEY }}

  deploy:
    needs: build
    runs-on: ["self-hosted", "linux", "x64", "my-runner"]
    permissions: {}
    steps:
      - run: sudo id-app-deploy my_app "$GITHUB_SHA"

  prune:
    needs: deploy
    uses: iDStudi0/id_toolbox/.github/workflows/ghcr-prune.yml@<sha> # v4.0.1
    permissions:
      packages: write
    with:
      packages: my_app-api,my_app-web
      cache-packages: my_app-cache
```

## Mettre à jour un projet

Changer le tag dans la devDependency (`#v1.0.0` → `#v1.1.0`) et, dans les `uses:` des workflows, le SHA (`git rev-parse v1.1.0^{commit}`) et le commentaire de version, puis `bun install`, `bun run typecheck` et `bun run quality:fix`. Dependabot (`github-actions`) propose la mise à jour des `uses:` tout seul, SHA et commentaire compris.

## Développer le toolbox

```sh
bun install
bun run typecheck
bun run quality:fix
```

Publier une version : mettre à jour `version` dans `package.json` et la version des exemples de ce README (devDependency et `uses:`), committer, puis pousser un tag `vX.Y.Z`. La release échoue si un exemple n'est pas à la version du tag.

- **patch** : correction sans effet sur les projets.
- **minor** : ajout qui ne casse rien (nouveau preset, nouvelle option de `fivem-build`).
- **major** : changement qui peut faire échouer le typecheck, le lint ou le build d'un projet existant (règle plus stricte, preset modifié).
