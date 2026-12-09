// En Node, no en el `run:` de lefthook: en Windows ese shell no es un sh POSIX fiable.
import { spawnSync } from "node:child_process";

const instalado =
  spawnSync(process.platform === "win32" ? "where" : "which", ["gitleaks"], {
    stdio: "ignore",
    shell: false,
  }).status === 0;

if (!instalado) {
  console.log("gitleaks no instalado, se revisa en el CI");
  process.exit(0);
}

const res = spawnSync(
  "gitleaks",
  ["git", "--pre-commit", "--staged", "--redact", "--no-banner"],
  { stdio: "inherit", shell: false },
);

process.exit(res.status ?? 1);
