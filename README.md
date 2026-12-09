# initiative-developer

Where Initiative's plug-ins are built and published.

- **`registry/`** builds the signed catalogue Initiative follows: every plug-in
  and piece of content listed there, its publisher, and for a plug-in the keys
  and the most it may ever be granted. The catalogue is a [TUF](https://theupdateframework.io/)
  repository, so a deployment only ever installs what the keys it already
  trusts have signed, and can tell a stale catalogue from a current one.
- **`plugins/`** holds the plug-ins we publish, built on
  [initiative-plugin-sdk](https://github.com/beyonders-studio/initiative-plugin-sdk).
  They are one pnpm workspace: `pnpm install` at the root installs every
  plug-in from one lockfile.

A listing is added by a pull request that adds its source under
`registry/sources/<publisher>/<listing>/`. Merging it publishes it.

Each plug-in is released on its own, at the version in its `package.json`:
its definition, manifest and registry listing take the version from there.
**Actions → Release** (or `scripts/release/cut <folder> patch|minor|major`,
with `--dry-run` to preview) opens a plug-in's release pull request: its
version moved, its changelog's `[Unreleased]` section named for it, and its
manifest and registry source rebuilt. Merging it publishes a GitHub Release
tagged `<folder>-plugin-v<version>`, with that version's changelog section.
A new plug-in needs a folder under `plugins/` and nothing else: CI
(`plugins.yml`) and releases find it there.

MIT licensed.
