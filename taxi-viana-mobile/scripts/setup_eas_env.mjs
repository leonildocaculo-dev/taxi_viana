/**
 * Regista no EAS as variáveis do ficheiro .env local.
 *
 * OPCIONAL: a app já leva a configuração do Firebase embebida no build
 * (app.config.js → extra.firebase), por isso o APK funciona sem isto.
 * Usa este script apenas quando quiseres que um perfil de build aponte para
 * OUTRO projeto Firebase (staging, testes, cliente diferente).
 *
 *   npx eas login
 *   node scripts/setup_eas_env.mjs                # pré-visualiza
 *   node scripts/setup_eas_env.mjs --apply        # regista mesmo
 */
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";

const APPLY = process.argv.includes("--apply");
const ENVIRONMENT = process.argv.includes("--preview") ? "preview" : "production";

if (!existsSync(".env")) {
  console.error("Não encontrei o ficheiro .env na raiz do projeto.");
  process.exit(1);
}

const vars = readFileSync(".env", "utf8")
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith("#") && line.includes("="))
  .map((line) => {
    const index = line.indexOf("=");
    return { name: line.slice(0, index).trim(), value: line.slice(index + 1).trim() };
  })
  .filter((entry) => entry.name && entry.value);

if (vars.length === 0) {
  console.error("O ficheiro .env não tem variáveis preenchidas.");
  process.exit(1);
}

console.log(`\nVariáveis a registar no ambiente "${ENVIRONMENT}" do EAS:\n`);
for (const { name, value } of vars) {
  console.log(`  ${name} = ${value.slice(0, 8)}${value.length > 8 ? "…" : ""}`);
}

if (!APPLY) {
  console.log("\nPré-visualização apenas. Corre outra vez com --apply para registar.\n");
  process.exit(0);
}

for (const { name, value } of vars) {
  try {
    execFileSync(
      "npx",
      ["eas", "env:create", "--name", name, "--value", value,
       "--environment", ENVIRONMENT, "--visibility", "plaintext", "--non-interactive"],
      { stdio: "inherit", shell: true }
    );
    console.log(`  registada: ${name}`);
  } catch {
    console.warn(`  falhou (já existe?): ${name}`);
  }
}

console.log("\nConcluído. Confirma com: npx eas env:list\n");
