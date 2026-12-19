export declare function localCerts(): { dir: string; cert: string; key: string };

export declare function devHttps(command: string): { cert: Buffer; key: Buffer } | undefined;

export declare function apiProxy(target: string): {
	"/api": { target: string; rewrite: (path: string) => string; xfwd: boolean; ws: boolean };
};
