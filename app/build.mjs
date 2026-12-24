// Build the static dashboard bundle: src/dashboard.js -> dashboard.bundle.js
// Output stays a plain static folder (index.html, app.html, bundle, assets)
// ready for Vercel / GitHub Pages. Run from project root: node app/build.mjs
import * as esbuild from "esbuild";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));

await esbuild.build({
  entryPoints: [path.join(here, "src/dashboard.js")],
  bundle: true,
  format: "esm",
  platform: "browser",
  target: ["es2022"],
  minify: true,
  sourcemap: false,
  loader: { ".wasm": "file" },
  assetNames: "[name]-[hash]",
  outdir: here,
  outfile: undefined,
  entryNames: "dashboard.bundle",
  define: { "process.env.NODE_ENV": '"production"', global: "globalThis" },
  plugins: [{
    // @fhevm/sdk only touches node:url inside a real-Node branch that never
    // runs in the browser; stub node: builtins so esbuild can bundle it.
    name: "stub-node-builtins",
    setup(build) {
      build.onResolve({ filter: /^node:/ }, (args) => ({ path: args.path, namespace: "stub" }));
      build.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export default {};", loader: "js" }));
    },
  }],
  logLevel: "info",
});
console.log("dashboard bundle built");
