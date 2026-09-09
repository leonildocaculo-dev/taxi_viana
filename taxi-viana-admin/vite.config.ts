import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// `base: "./"` gera caminhos relativos no build: a pasta `dist/` pode ser
// copiada para qualquer subdiretório do htdocs do XAMPP e funciona na mesma.
export default defineConfig({
  plugins: [react()],
  base: "./",
  server: { port: 5174, open: true },
  build: {
    outDir: "dist",
    sourcemap: false,
    rollupOptions: {
      output: {
        // O SDK do Firebase e a maior parte do peso e quase nunca muda:
        // num chunk proprio, fica em cache entre versoes do painel.
        manualChunks: {
          firebase: ["firebase/app", "firebase/auth", "firebase/firestore"],
          react: ["react", "react-dom", "react-router-dom"],
        },
      },
    },
  },
});
