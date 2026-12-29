import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const kenkooooProxy = {
  "/api/kenkoooo": {
    target: "https://kenkoooo.com/atcoder",
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/api\/kenkoooo/, ""),
  },
};

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: kenkooooProxy,
  },
  preview: {
    proxy: kenkooooProxy,
  },
  build: {
    target: "esnext",
    rollupOptions: {
      output: {
        manualChunks: {
          "react-vendor": ["react", "react-dom", "react-router"],
        },
      },
    },
  },
});
