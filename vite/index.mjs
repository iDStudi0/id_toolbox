import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

export function localCerts() {
	let root = process.cwd();
	while (!existsSync(join(root, "bun.lock"))) {
		const parent = dirname(root);
		if (parent === root) throw new Error(`No bun.lock found above ${process.cwd()}.`);
		root = parent;
	}
	const dir = join(root, ".certs");
	return { dir, cert: join(dir, "localhost.pem"), key: join(dir, "localhost-key.pem") };
}

/** @param {string} command */
export function devHttps(command) {
	if (command !== "serve") return undefined;
	const { dir, cert, key } = localCerts();
	if (!existsSync(cert) || !existsSync(key)) {
		throw new Error(`Local HTTPS certificates not found in ${dir}: run \`bun run certs\` at the repository root.`);
	}
	return { cert: readFileSync(cert), key: readFileSync(key) };
}

/** @param {string} target */
export function apiProxy(target) {
	return {
		"/api": {
			target,
			rewrite: (/** @type {string} */ path) => path.replace(/^\/api/, ""),
			xfwd: true,
			ws: true,
		},
	};
}
