# CLAUDE.md: chrome-devtools-mcp

Chrome DevTools for agents (`chrome-devtools-mcp`) lets your coding agent (such as Antigravity, Claude, Cursor or Copilot)

Existing agent instructions in this repo still apply:

@.github/copilot-instructions.md
@AGENTS.md

## Layout

Directories: `docs/`, `scripts/`, `skills/`, `src/`, `tests/`, `third_party/`
Top-level files: `AGENTS.md`, `BUILD.gn`, `CHANGELOG.md`, `CREATOR_ATTRIBUTION.md`, `README.md`, `eslint.config.js`, `gemini-extension.json`, `mcp.json`, `package-lock.json`, `package.json`, `plugin.json`, `prettier.config.js`, `puppeteer.config.js`, `release-please-config.json` …

## Commands (from the manifests; confirm before relying on them)

| Task | Command |
|---|---|
| Install | `npm ci` |
| build | `npm run build` |
| test | `npm test` |
| typecheck | `npm run typecheck` |
| format | `npm run format` |

Node engines: `{"node": "^20.19.0 || ^22.12.0 || >=23"}`.

## CI

GitHub Actions: `conventional-commit.yml`, `pre-release.yml`, `presubmit.yml`, `publish-to-mcp-registry-on-tag.yml`, `publish-to-npm-on-tag.yml`, `release-please.yml`, `run-tests.yml`, `test-memory-leaks.yml`.
Actions minutes are capped at $0; don't add scheduled or heavy jobs without asking.

## Notes

- A full build needs Chromium `gn`/buildtools, which this environment does not have; leave the build alone unless that toolchain is present.

## Rules

- All original concepts, code and research here are Haley Ann Bird's proprietary IP. Don't copy, reuse or license them outside this repo.
- Never commit secrets, `.env` files or build output.
- Work on a branch and open a draft PR; Haley merges.
- Verify with real runs; say plainly when something was only inspected, not run.
