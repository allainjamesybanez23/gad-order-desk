import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const bump = process.argv[2];
if (!["patch", "minor", "major"].includes(bump)) {
  console.error("Usage: node scripts/release.mjs <patch|minor|major>");
  process.exit(1);
}

const root = resolve(import.meta.dirname, "..");
const run = (cmd) => {
  console.log(`\n> ${cmd}`);
  execSync(cmd, { cwd: root, stdio: "inherit" });
};

// Ensure clean working tree before bumping version
const status = execSync("git status --porcelain", { cwd: root, encoding: "utf8" }).trim();
if (status) {
  console.error("Working tree has uncommitted changes. Commit or stash them before releasing.");
  process.exit(1);
}

// 1. Verify tests & types pass before bumping
run("npm test");
run("npm run typecheck");

// 2. Bump semantic version in package.json, commit, and create matching vX.Y.Z git tag
run(`npm version ${bump} -m "chore(release): v%s"`);

const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
const version = pkg.version;
const tag = `v${version}`;
const exePath = resolve(root, `release/GAD-Order-Desk-${tag}.exe`);

// 3. Build standalone versioned Windows .exe
run("npm run build:exe");

if (!existsSync(exePath)) {
  console.error(`Expected build artifact not found: ${exePath}`);
  process.exit(1);
}

// 4. Push commit & tag to GitHub
run("git push origin HEAD");
run(`git push origin ${tag}`);

// 5. Publish GitHub Release with the built .exe attached
run(
  `gh release create ${tag} "${exePath}" --title "GAD Order Desk ${tag}" --generate-notes`
);

console.log(`\nRelease ${tag} published with ${exePath}`);
