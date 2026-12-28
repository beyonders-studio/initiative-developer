# Changelog

## [Unreleased]

## [11.0.0]

Built for Initiative 0.86.0 and plug-in API 13.0.

### Changed

- Built on initiative-plugin-sdk 13.0.0, and needs plug-in API 13.0 (Initiative 0.86.0).

## [10.0.0]

Built for Initiative 0.85.0 and plug-in API 12.0.

### Changed

- Built on initiative-plugin-sdk 12.0.0, and needs plug-in API 12.0 (Initiative 0.85.0).

## [9.2.0]

Built for Initiative 0.81.0. A *Delivery* dashboard shows how a repository
ships.

### Added

- A *Delivery* dashboard for a repository, with four new widgets: *Release
  frequency*, full releases a week over twelve weeks; *Lead time*, the median
  time from a pull request's merge to the first full release after it;
  *Patch releases*, the share of the last 90 days' releases that are patches,
  standing in for change failure rate; and *Waiting to ship*, merged pull
  requests no release has shipped yet. A published release, other than a
  pre-release, stands for a deploy. See the README.
- `list-releases`, a repository's published releases, and `merged-work`, its
  pull requests merged in recent days, each with the first full release it
  shipped in and the hours from merge to that release.

## [9.1.0]

Built for Initiative 0.81.0. Commits link to the tasks they name, and an
organization that already has the GitHub App can be connected by several
communities.

### Added

- A commit whose message names a task links to it when it is pushed, in the
  task's new *Commits* field beside its branches and pull requests. Each shows
  the commit's short SHA and the first line of its message. An existing GitHub
  App subscribes to the *Push* event by hand; see the README.

### Changed

- Built on initiative-plugin-sdk 11.4.1, and needs plug-in API 11.3 (Initiative 0.81.0).

### Fixed

- An organization that already has the GitHub App can be connected, so
  several communities can connect the same one. Connecting signs you in to
  GitHub first and connects the installation you control. Several are listed
  to pick from, and GitHub's install page opens only when you control none.

### Upgrading

- In the GitHub App's settings, under *Permissions & events*, subscribe to the
  *Push* event. Commits pushed before then do not link.

## [9.0.0]

Built for Initiative 0.80.0. The listing pictures a member's own GitHub
widgets and a task's linked pull requests and branch, and an operator's
GitHub App values are checked with GitHub when saved.

### Added

- GitHub checks the GitHub App's values when an operator saves them: the App ID and private key must sign for an app GitHub knows, and its name and client ID must be the ones given. Values from two different apps, or a mistyped name, are refused with the field to fix and GitHub's own value beside it, instead of an install page that 404s later.

### Changed

- The marketplace listing pictures a member's own widgets (review requests, pull requests, and the pull requests that name a task) and a task's GitHub section with its linked pull requests and branch, beside the overview dashboard.
- Built on initiative-plugin-sdk 11.1.0, and needs plug-in API 11.0 (Initiative 0.80.0).

### Fixed

- An organization's owner can connect it again. The GitHub App asks for
  Members read, which GitHub requires before it shows who administers the
  organization; without it every organization was refused as not theirs.

### Upgrading

- In the GitHub App's settings, give it Members: *Read-only* under
  Organization permissions. Each organization owner then accepts the new
  permission in GitHub.

## [8.0.0]

Who may use GitHub is a permission each role in an initiative holds, and the
listing shows the GitHub mark and a picture of the overview dashboard.

### Added

- A picture of the overview dashboard on the listing.

### Changed

- Built on initiative-plugin-sdk 10.1.0, and needs plug-in API 10.1.
- Every role in an initiative starts with GitHub's use there (its task actions, fields and widgets), and a community takes it off a role in that role's settings, as for a tool.
- The listing's picture is the GitHub mark.

## [7.0.0]

Tasks link to the GitHub branches and pull requests that name them, a member
sees their own review requests and pull requests in any community, and a write
can be made as the organization.

### Added

- A task reference prefix on each install, made from the community's name and
  held by no other community on the server, which an admin may rename. A branch
  whose name holds a task's reference, such as `acme-42`, or a pull request
  whose branch, title or description holds it, links to that task; references
  made with an earlier prefix keep linking.
- *Pull requests* and *Branches* on tasks: each linked pull request with its
  status, review and checks, and each branch, shown as deleted once it is gone
  from GitHub. GitHub's deliveries move them at once, and a re-read every 15
  minutes settles checks and makes good a delivery lost on the way.
- A *GitHub* section for tasks: the task's reference, its links, **Start a
  branch** (creates the task's branch in GitHub as you) and **Link a pull
  request**, with **Unlink** on each link, and help behind its "?".
- `recently-updated`: the organization's pull requests changed since a time,
  with their status, review and checks. `get-pull-request` also answers a pull
  request's `review` and `checks`.
- `my-review-requests` and `my-pull-requests`, with the *Your review requests*
  and *Your pull requests* widgets: a member's open pull requests waiting on
  their review, and their own, read with their own GitHub account alone. They
  name no organization, so they work in any community with the plug-in,
  whether or not it has connected one.
- `linked-work` and the *Linked pull requests* widget: the organization's open
  pull requests that name one of the community's tasks, with each task they
  name.
- Writes can be made as the organization. When another plug-in calls one as
  the community, such as an automation posting as the organization or moving
  a project card, it runs on the organization's installation, and GitHub shows
  the GitHub App as its author; made as a member, it still runs on their own
  GitHub account. Start a branch stays the member's alone.

### Changed

- The GitHub App asks for Contents read and write, where it read, and for
  Checks and Commit statuses read, and subscribes to the Delete, Pull request
  review and Check suite events.
- The plug-in asks a community to let it read projects (`projects:read`): it
  keeps its links on tasks.
- Initiative asks GitHub for the organization's installation tokens with read
  access and, for the writes made as the organization, write access to issues
  and pull requests, where they carried all of the GitHub App's permissions.
  No installation token can change a repository's contents. An organization's
  installation tokens are also asked for its Projects permission, for reading
  its project boards and moving cards; an installation on a personal account
  is asked for no organization permission.

### Upgrading

- In the GitHub App's settings, give it Contents: *Read and write*, Checks:
  *Read-only* and Commit statuses: *Read-only*, and subscribe it to the
  Delete, Pull request review and Check suite events. Each organization owner
  then accepts the new permissions in GitHub, Contents write, Checks read and
  Commit statuses read.
- A GitHub installation on a personal account is connected once more, with
  **Connect** on *GitHub organization*, so the plug-in searches its pull
  requests as a user's. An organization's carries on as it is.
- In each community, a superadmin accepts this version from the plug-in's
  **Update** button, letting it read projects.
- Built on initiative-plugin-sdk 8.0. Needs an Initiative serving plug-in
  API 8.0, which keeps a declarative plug-in's lists, settings, actions and
  schedules, resolves a request's connection by the call's actor, and narrows
  the tokens it mints by the account each installation is on; an older
  Initiative refuses to install it.

## [6.0.0]

### Changed

- Built on `initiative-plugin-sdk` 6.0, and the manifest names the oldest
  plug-in API contract it needs: `min_plugin_api` `"6.0"`. An Initiative
  serving an older contract, or another major, refuses to install it.

## [5.0.0]

Published under BeyondersStudio, the organization's new name.

### Changed

- The plug-in's public id is `beyonders-studio.github`, where it was
  `morelitea.github`. Every endpoint and announcement id starts
  `plugin.beyonders-studio.github.`, another plug-in the community lets use
  GitHub is granted `plugins:beyonders-studio.github`, and the dashboard is
  `beyonders-studio.github-overview`.
- The registry lists it under the publisher `beyonders-studio`.
- The webhook URL is `{APP_URL}/api/v1/plugin-hooks/beyonders-studio.github`.

### Upgrading

- An Initiative sees this as a different plug-in from `morelitea.github`.
  Install it afresh and reconnect the GitHub organization; automations and
  dashboards that call `plugin.morelitea.github.*` need pointing at the new
  ids. In the GitHub App's settings, change the webhook URL to the one above.

## [4.0.0]

Renamed for Initiative's plug-ins.

### Changed

- The listing is a `plugin`, and every endpoint and announcement id starts
  `plugin.morelitea.github.` instead of `app.morelitea.github.`.
- Another plug-in the community lets use GitHub is granted
  `plugins:morelitea.github`.
- Built on [initiative-plugin-sdk](https://github.com/beyonders-studio/initiative-plugin-sdk)
  2.0.0.

### Upgrading

- Needs an Initiative that speaks plug-ins. An older one refuses this
  manifest.

## [3.1.0]

Connecting an installation asks who controls its account.

### Changed

- Connecting an organization's installation needs an admin of that
  organization, and connecting a personal account's installation needs that
  account. Initiative checks it when you authorize, with no new permission.
- `repo` names one repository of the connected organization: a name GitHub
  could not give a repository answers `repository-required`, or `not-found`
  from a write.

### Upgrading

- Needs Initiative 0.75.0 or later.

## [3.0.0]

The app runs inside Initiative.

### Changed

- Initiative makes every call to GitHub itself, from what the manifest
  declares, and reshapes GitHub's answers. There is no image, Compose service,
  key or Connect step: set it up by creating the GitHub App, then install it.
- Initiative turns GitHub's deliveries into the six announcements itself, and
  checks every 15 minutes that each organization's installation still exists.
- Pull requests waiting on your review have their own endpoint,
  `review-queue`, which asks GitHub as you. `find-pull-requests` searches as
  the organization and takes a reviewer's login, not `@me`.
- A read of a repository the installation does not cover answers GitHub's own
  `not-found`. A refusal answers `not-authorized`, and GitHub limiting
  requests is a failure to retry rather than an answer.
- `label` sets the issue's whole set of labels in one change.

### Upgrading

- Needs Initiative 0.75.0 or later.
- After upgrading, stop and remove the old `github` service and its
  `github_data` volume.
- Move dashboards and automations that pass `review_requested: "@me"` to
  `find-pull-requests` over to `review-queue`.

## [2.6.0]

Initiative can set the app up, and ends a member's authorization itself.

### Changed

- The app's manifest describes the GitHub App it needs, so Initiative can
  create it with one button on the app's registration and enter its six values
  itself. The permissions and events are the ones the README lists for
  registering it by hand.
- The listing carries the Compose service to run the app beside Initiative,
  which Initiative shows on the app's registration to copy.
- Initiative ends a member's GitHub authorization itself, with the GitHub
  App's values it already holds. The app no longer needs the client ID and
  secret, and no longer has a revoke hook.

### Upgrading

- Needs Initiative 0.75.0 or later; an older one refuses this manifest.
- Take this version's manifest and image together: an Initiative still holding
  2.5.0's manifest calls the revoke hook, which this version no longer has.
- Remove `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` from the app's settings;
  it no longer reads them.

## [2.5.0]

The app keeps its own key.

### Changed

- With no `INITIATIVE_APP_PRIVATE_KEY`, the app makes a signing key on first
  start and keeps it in `/data` (`INITIATIVE_APP_DATA_DIR`). Mount a volume
  there so the key survives a restart.
- Every start logs `app key fingerprint: <thumbprint> (kid <kid>)`, to check
  against the fingerprint Initiative shows when it pins the app's keys.

### Upgrading

- Nothing to do: a key given in the environment is used as before.

## [2.4.0]

Rebuilt on the Initiative app SDK, with no change to what it does.

### Upgrading

- Needs an Initiative that types the tokens it sends apps.

## [2.3.0]

Initiative runs the organization check.

### Changed

- Every 15 minutes, Initiative asks the app whether each community's GitHub
  installation still exists. The app no longer runs a timer of its own.
- `/readyz` answers as soon as the process is up.

### Upgrading

- Needs an Initiative that runs app schedules.
- Remove `SYNC_INTERVAL_SECONDS` from the app's settings; it is no longer
  read.

## [2.2.0]

Initiative receives GitHub's webhooks.

### Changed

- GitHub's webhook deliveries go to Initiative, which checks them and hands
  each to the app for every community connected to the installation it came
  from. Initiative keeps each announcement and delivers it until it is taken,
  so none is lost while a subscriber is away.
- The app needs no public address: only Initiative calls it.

### Upgrading

- Needs an Initiative that receives app webhooks.
- On the GitHub App, set the webhook URL to
  `{APP_URL}/api/v1/app-hooks/morelitea.github`. Nothing else changes there.
- Enter the GitHub App's webhook secret as the *Webhook secret* vendor value
  on the app's registration, and remove `GITHUB_WEBHOOK_SECRET` from the app's
  settings.

## [2.1.0]

Other apps can use GitHub through Initiative.

### Added

- Every read and write can be called by another app the community has let use
  GitHub. A read answers on the organization's installation, whether the app
  calls as the community or as a member. A write runs only as a member, on
  their own GitHub account; a member who has not connected is told to.
- The reads *who can be assigned*, *branches* and *milestones*, which fill
  the assignee, reviewer, *waiting on* and milestone choices.
- The announcements *a release was published*, *a pre-release was published*
  and *a tag was pushed*.

### Upgrading

- Needs an Initiative that lets apps call one another.
- On the GitHub App, add the Contents: read permission and the Release and
  Create events. Each organization's owner approves the new permission on
  GitHub; until then its releases and tags are not announced.

## [2.0.0]

Initiative runs the GitHub connections.

### Changed

- Initiative sends people to GitHub's install and authorization pages, keeps
  every token, renews members' tokens and mints the organization's
  installation tokens. The app asks it for a token for each call, and ends a
  member's authorization at GitHub when Initiative calls its revoke hook.
- A write GitHub refuses for want of a permission the organization did not
  grant answers GitHub's own `forbidden`, rather than being refused before it
  is sent.
- The configuration is reported unavailable when no installation token can be
  had for several syncs in a row.

### Upgrading

- Needs an Initiative that runs app connections. On the GitHub App, the
  callback URL becomes `{APP_URL}/api/v1/app-connections/callback` and the
  setup URL `{APP_URL}/api/v1/app-connections/setup`; the GitHub App's client
  ID, client secret, slug, app ID and private key are entered on the app's
  registration in Initiative.
- Members connect their GitHub account again, once.
- `APP_PUBLIC_URL`, `GITHUB_APP_PRIVATE_KEY` and `GITHUB_APP_SLUG` are no
  longer read.

## [1.0.0]

Rewritten on the installation-token platform.

### Changed

- The app keeps no database. The organization's GitHub installation is kept in
  the app's configuration in Initiative, and each member's GitHub authorization
  in their own connection there.
- The app signs in to Initiative with its own key instead of a shared secret.
  Installing it is done in Initiative alone; there is no registration step per
  community.
- Announcements are handed to Initiative, which delivers them to subscribers.
- Reads answer on the organization's installation. Writes run on the member's
  own GitHub account and never fall back to the app.
- Turning the app off in Initiative pauses it and keeps every member's GitHub
  authorization; only removing it ends them.

### Upgrading

- Existing installs are removed and installed again, then the GitHub
  organization is connected again and members connect their accounts again.
- On the GitHub App's settings, the setup URL and webhook URL change to the
  ones listed in the README, and the Contents permission and the Release and
  Create events are no longer needed.
- `DATABASE_URL`, `APP_ENCRYPTION_KEY`, `INITIATIVE_APP_SECRET` and
  `OUTBOX_INTERVAL_SECONDS` are no longer read. `INITIATIVE_APP_PRIVATE_KEY`
  and `INITIATIVE_APP_KEY_ID` are new.
