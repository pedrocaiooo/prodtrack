import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";

// Gera um único index.html autossuficiente (JS+CSS embutidos),
// que abre por file:// com dois cliques, sem servidor.
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  build: { target: "es2018", cssCodeSplit: false, assetsInlineLimit: 100000000, chunkSizeWarningLimit: 5000 },
});
