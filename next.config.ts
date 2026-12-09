import { NextConfig } from "next";

const nextConfig: NextConfig = {
	output: "standalone",
	// The e2e dev server builds into its own folder so it can run beside `next dev`.
	distDir: process.env.NEXT_DIST_DIR ?? ".next",
	typedRoutes: true,
	// Packing gear moved from the closet into Gear: keep old links working.
	async redirects() {
		return [
			{ source: "/closet/packing-gear", destination: "/gear/luggage", permanent: true },
			{ source: "/closet/packing-gear/:tab(luggage|containers)", destination: "/gear/:tab", permanent: true },
			// Places became Inventory, and Bathroom's stock screens moved into it,
			// leaving the catalog at the top of Bathroom.
			{ source: "/places", destination: "/inventory", permanent: true },
			{ source: "/bathroom/catalog", destination: "/bathroom", permanent: true },
			{ source: "/bathroom/consumables", destination: "/inventory/stock", permanent: true },
			{ source: "/bathroom/launderables", destination: "/inventory/laundry", permanent: true },
			{ source: "/bathroom/appliances", destination: "/inventory", permanent: true },
			// Furniture grew into Home, which holds the rest of a home's things too.
			{ source: "/furniture/:path*", destination: "/home/:path*", permanent: true },
		];
	},
	// The CI image build skips the typecheck for speed (SKIP_TYPECHECK=1); run
	// `npx tsc --noEmit` locally instead.
	typescript: { ignoreBuildErrors: process.env.SKIP_TYPECHECK === "1" },
	serverExternalPackages: [
		"argon2",
		"@prisma/adapter-better-sqlite3",
		"better-sqlite3",
		"@anthropic-ai/claude-agent-sdk",
		"@huggingface/transformers",
		"onnxruntime-node",
		"sharp",
		// Spawns worker threads and resolves the worker file by path — must not be
		// bundled. The image worker pool (image-pool.server.ts) loads it.
		"piscina",
	],
	// Native modules loaded via dlopen at runtime are missed by Next's standalone
	// tracer, so include them explicitly: argon2's prebuild and sharp's libvips
	// `.so` (shipped in @img/sharp-libvips-linux-*). The @img/sharp globs match
	// whatever the build platform installed — linux-arm64 locally, linux-x64 on the
	// NAS — so this stays architecture-agnostic. Runner is glibc (node:24-slim).
	outputFileTracingIncludes: {
		"/": [
			// The image worker is loaded at runtime by Piscina via an absolute path
			// (process.cwd()/workers/...), so Next's tracer never sees it. Ship it
			// explicitly; Node runs the .ts directly via native type stripping.
			"./workers/**/*",
			"./node_modules/argon2/prebuilds/linux-arm64/*",
			"./node_modules/argon2/prebuilds/linux-x64/*",
			// better-sqlite3's native binding is loaded through `bindings` (dlopen).
			"./node_modules/better-sqlite3/build/Release/better_sqlite3.node",
			"./node_modules/@img/**/*",
			"./node_modules/sharp/**/*",
			// onnxruntime-node's binding.node dlopens libonnxruntime.so.1, which the
			// tracer also drops (used by inpaint and @huggingface/transformers).
			"./node_modules/onnxruntime-node/**/*",
			// The Claude Agent SDK spawns a native CLI binary shipped in a per-platform
			// optional package; the tracer drops it (it's spawned, not required).
			"./node_modules/@anthropic-ai/claude-agent-sdk-linux-arm64/**/*",
			"./node_modules/@anthropic-ai/claude-agent-sdk-linux-x64/**/*",
		],
	},
};

export default nextConfig;
