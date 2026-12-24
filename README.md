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
its definition, manifest and registry listing take the version from there,
and only a release moves it. **Actions → Release** runs the release workflow
every Beyonders Studio repository shares (`beyonders-studio/.github`) for the
plug-in named by its folder. A code owner starts it, and a code owner
approves each run; tick **dry-run** to see what it would do first.

- **patch**, **minor** or **major** cuts `release/<folder>-plugin-v<version>`
  from `main` and opens its pull request into `main`: the version moved, the
  changelog's `[Unreleased]` section named for it, and the manifest and
  registry source rebuilt (`scripts/release/prepare`). `releaseNotes` and
  `minAppVersion` in the plug-in's `src/plugin.ts` are set on `main` before
  the cut.
- **backport** brings pull requests already merged into `main`
  (**pull-requests**: `92, 93`) into the plug-in's open release (**into**:
  `release/github-plugin-v10.0.1`), through a pull request into its branch.

The release pull request merges itself once it is approved and its checks
pass, as a merge commit so the tag names the commit they ran on. That tags it
`<folder>-plugin-v<version>`
(`tag-release.yml`), and the tag publishes its GitHub Release, with that
version's changelog section (`plugin-releases.yml`). A new plug-in needs a
folder under `plugins/`, which CI (`plugins.yml`) finds, and a line in the
Release button's list of plug-ins (`release.yml`).

MIT licensed.
