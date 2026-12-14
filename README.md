# NuzDiary

A desktop app for recording progress during Pokémon Nuzlocke runs: encounters, team, deaths and run history.

A learning project to explore building and shipping apps outside Unity, built with **Tauri 2 + React + TypeScript**. There's also a web version: **https://duesette.github.io/NuzDiary/**

![NuzDiary's screens](docs/showcase.png)

Questions, suggestions or credit requests: open an issue, or write to **contact@nuzdiary.simplelogin.com**.

## Prerequisites

| Tool | Why | Install |
|---|---|---|
| **Node.js** (LTS or newer) + npm | Runs the frontend tooling (Vite, TypeScript, Tauri CLI) | macOS: `brew install node` · others: [nodejs.org](https://nodejs.org) |
| **Rust** (stable) | Compiles the native Tauri core | [rustup.rs](https://rustup.rs) (recommended) or `brew install rust` |
| **Platform tools** | Native build dependencies | macOS: `xcode-select --install` · Windows/Linux: see [Tauri prerequisites](https://tauri.app/start/prerequisites/) |

Check everything is detected with `npx tauri info` (after `npm install`).

## Getting started

```bash
git clone git@github.com:DueSette/NuzDiary.git
cd NuzDiary
npm install          # downloads frontend dependencies into node_modules/
npm run tauri dev    # starts Vite, compiles Rust, opens the app window
```

The **first** `tauri dev` takes a few minutes: Cargo compiles all Rust dependencies once and caches them in `src-tauri/target/`. Later runs take seconds.

While it runs:
- edits in `src/` (React/TypeScript) hot-reload instantly;
- edits in `src-tauri/` (Rust) recompile and restart the app;
- right-click in the window → **Inspect Element** for dev tools and the JS console.

## Building a release

```bash
npm run tauri build
```

The app and installer are written to `src-tauri/target/release/bundle/` (e.g. `.app` and `.dmg` on macOS).

## Project layout

| Path | Contents |
|---|---|
| `src/` | Frontend: React components and CSS |
| `src-tauri/src/` | Rust core: app setup and commands callable from the UI |
| `src-tauri/tauri.conf.json` | App name, identifier, window settings, build commands |
| `src-tauri/capabilities/` | Permissions the UI has to native features |
| `package.json` / `src-tauri/Cargo.toml` | Frontend and Rust dependency manifests |

Generated folders are not committed and are recreated automatically: `node_modules/` (by `npm install`), `dist/` (by builds), `src-tauri/target/` and `src-tauri/gen/schemas/` (by Cargo/Tauri). If a build behaves oddly, `cargo clean` inside `src-tauri/` resets the Rust cache.

## Recommended editor

[VS Code](https://code.visualstudio.com) with the extensions suggested on opening the folder (**rust-analyzer**, **Tauri**), plus **Even Better TOML**.
