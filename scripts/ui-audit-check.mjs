import { spawnSync } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
const step = process.argv[2] ?? "final";
mkdirSync("ui-audit", { recursive: true });
for (const [name, command] of [
  ["lint", "npm run lint"],
  ["typecheck", "npx tsc --noEmit"],
  ["build", "npm run build"],
]) {
  const result = spawnSync(command, {
    shell: true,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    windowsHide: true,
  });
  writeFileSync(
    `ui-audit/checks-${step}-${name}.txt`,
    `${result.stdout ?? ""}${result.stderr ?? ""}`,
  );
  console.log(`${step} ${name}: ${result.status}`);
}
