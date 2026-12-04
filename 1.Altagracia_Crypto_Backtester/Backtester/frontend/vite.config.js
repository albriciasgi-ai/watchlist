import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 9001,
    // El manual (docs/manual, 03/12/2026) vive fuera de esta carpeta: se deja leer la del repositorio
    fs: { allow: [path.resolve(__dirname, "../../..")] },
    proxy: {
      "/api": {
        target: "http://127.0.0.1:9000",
        changeOrigin: true,
      },
    },
  },
});
