#!/usr/bin/env bun
import { mkdirSync } from "node:fs";
import { localCerts } from "../vite/index.mjs";

if (!Bun.which("mkcert")) {
	console.error("mkcert is not installed: https://github.com/FiloSottile/mkcert#installation");
	process.exit(1);
}

function mkcert(args: string[]) {
	const { exitCode } = Bun.spawnSync(["mkcert", ...args], { stdio: ["inherit", "inherit", "inherit"] });
	if (exitCode !== 0) process.exit(exitCode ?? 1);
}

const { dir, cert, key } = localCerts();
mkdirSync(dir, { recursive: true });
mkcert(["-install"]);
mkcert(["-cert-file", cert, "-key-file", key, "localhost", "127.0.0.1", "::1"]);
