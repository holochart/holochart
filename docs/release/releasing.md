# Releasing

Plan E21.3. Releases are automated with [Changesets](https://changesets.dev) (`@changesets/cli`
v3) and [`.github/workflows/release.yml`](../../.github/workflows/release.yml). Nothing is published
from a laptop.

## Flow

1. **Contributors add changesets.** A PR that changes a published package runs `pnpm changeset`,
   picks the bump type, and commits the generated `.changeset/*.md` file (see CONTRIBUTING.md).
2. **Version PR.** On every push to `main` with pending changesets, the `version PR` job
   (`changesets/action@v2`, the line for Changesets v3) runs `pnpm version-packages`
   (`changeset version`) and opens or updates a PR titled `chore(release): version packages`, with
   ` (alpha)` appended in pre mode. The PR has the new versions and a `CHANGELOG.md` per package,
   and it consumes the changeset files. In pre mode they move to `.changeset/pre/`, which doesn't
   count as pending.
3. **Merge the version PR** when you want to release.
4. **Pack.** On that push there are no pending changesets, so the `pack` job builds the packages
   and runs `changeset pack`. It asks npm which versions are unpublished, packs them
   (`workspace:*` becomes the exact version) and picks each one's dist-tag. The job then runs
   `publint` and `arethetypeswrong` on those tarballs (`tests/package/lint.ts`, as the CI
   `package checks` job does). The pre-approval checks verify each archive's SHA-256 against
   the publish plan before using it. For the Node export tools and MCP server the job also
   installs the plan's tarballs into a clean npm consumer, resolves dependencies outside the plan
   from the public registry, and checks the installed entry points. When the export tarball
   declares `refreshDeck`, the check runs that API and `holochart refresh` on an unlinked deck.
   That verifies the installed parser and CLI without launching a browser. The summary lists
   the publish plan and omits unreleased `0.0.0` placeholders (`.github/scripts/publish-plan.ts`).
   If nothing is left, the run ends here. For a nonempty plan, the pack job includes
   `sbom.cdx.json` in the release artifact.
   It describes the npm runtime dependency tree resolved from the exact planned archives and
   checks the archive digests before the publish job can start.
   When the plan includes a new `@mk7s/holochart` version, the Plotly report job compares
   the pinned mock corpus in Chromium before the publish job starts.
5. **Approve.** The `publish to npm` job targets the `npm` environment and waits for a required
   reviewer. It fails immediately if it has no npm credentials: neither the `NPM_TOKEN` secret nor
   `NPM_TRUSTED_PUBLISHING=true`.
6. **Publish.** `changeset publish --from-pack-dir` publishes the exact tarballs from step 4,
   with npm provenance, under the plan's dist-tag (in pre mode, the pre tag, e.g. `alpha`). It
   creates git tags (`@mk7s/holochart-core@0.1.0-alpha.0`, …), and the job pushes them. The job
   creates a GitHub release when the plan publishes a new `@mk7s/holochart` version, using its
   `packages/holochart/CHANGELOG.md`, marked as a prerelease for `-alpha` and similar versions.
   It attaches the CycloneDX SBOM, the per-trace Plotly compatibility summary, the per-mock
   results, and the schemas of that version, which the pack job generates: `plot-schema.json`
   (every attribute) and `figure-json-schemas.tar.gz` (the JSON Schemas the docs site serves
   under `schema/v1/`).
   A tools-only release neither recreates the chart's GitHub release nor runs the PyPI build.
7. **Container.** The `render container` jobs build the
   [self-hosted render service](../../apps/docs/guides/hosted-rendering.md) from the released
   commit for amd64 and arm64, smoke-test both, and push
   `ghcr.io/holochart/holochart-render:<version>`. They also move the `alpha` tag (or the current
   pre tag) to it, or `latest` for a stable version. If they fail, npm is already published:
   fix the cause and re-run only the failed jobs.
8. **Afterwards.** The same push to `main` also runs the docs deploy (docs.yml). jsDelivr and unpkg
   serve the new version automatically, for example
   `https://cdn.jsdelivr.net/npm/@mk7s/holochart@<version>/dist/holochart.iife.min.js` and its 3D
   add-on, `…/dist/holochart-3d.iife.min.js`.

Local equivalents, for inspection only: `pnpm changeset status --verbose`, and `pnpm release:pack`,
which writes tarballs and `publish-plan.json` to `release-artifacts/` (delete it afterwards).
Never run `changeset version` or `changeset publish` on a working copy you intend to push: the
version PR does the first, and the workflow does the second.

## Why one fixed version

The published packages are one Changesets `fixed` group (`.changeset/config.json`), so any
release bumps all of them to the same version, even unchanged ones. We chose `fixed` over `linked`
(which aligns versions only among packages that are released) and over independent versions
because:

- The packages are one product split for tree-shaking: they depend on each other with
  `workspace:*`, the full bundle re-exports all of them, and the runtime's trace/component
  contracts are internal between them. Mismatched versions would be an unsupported combination
  anyway.
- Users, docs, the CDN URL, and bug reports refer to a single "Holochart 0.4.2".
- The three.js range and deprecation windows are stated per release, not per package.

The cost is version bumps without changes for some packages, which is cheap. Private workspace
packages (`apps/*`, `examples`, `tools/*`) are never versioned or tagged
(`privatePackages: false`). A new published package must be added to the `fixed` list, to
`tests/bundle/size/entries.ts`, and start at the group's current version.

A changeset that names only some packages bumps the whole group, but only the named packages get
its text in their `CHANGELOG.md`. The others get the version heading and an "Updated dependencies"
line. Name every package a change matters to.

## Maintainer setup (one-time)

The Release workflow is **skipped** until the repository variable `RELEASE_ENABLED` is `true`, so
pushes to `main` don't show a failing run in the meantime.

1. **npm.** Make sure the `mk7s` npm org owns the `@mk7s` scope and you are an owner of it.
2. **npm credentials.** Use one of these:
   - **Token** (needed for the first publish, see below): a **granular access token** with read
     and write access to the `@mk7s` scope (packages and org), allowed to bypass 2FA for
     publishing, with an expiry you'll track. Store it as the `npm` environment secret
     `NPM_TOKEN` (step 3).
   - **Trusted publishing** (OIDC, no long-lived token, recommended once the packages exist).
     Near an approved release, set up a trusted publisher for every published package in the
     release plan. Use npmjs.com → package Settings → Trusted publishing → GitHub Actions, with
     organization/user `holochart`, repository `holochart`, workflow `release.yml`, environment
     `npm`, and direct publish enabled. A new trust binding expires if no successful publish
     validates it within two days. See [npm's trusted publisher setup](https://docs.npmjs.com/trusted-publishers/).
     Trust can only be configured after a package exists in the registry. Release new package
     names through the approved first-publish path before moving the entire release plan to OIDC.
     In OIDC mode the pack job checks the actual plan against npm and lists missing public names
     before it requests approval for the publish job. This cannot check the publisher bindings.
     [npm staged publishing](https://docs.npmjs.com/staged-publishing/) can bootstrap a new name
     with a public placeholder while maintainers review the actual version with 2FA.
     For an existing package, a signed-in maintainer can use
     `npm trust github <package> --repo holochart/holochart --file release.yml --env npm --allow-publish`.
     See [the npm trust command](https://docs.npmjs.com/cli/v12/commands/npm-trust/) for permissions.
     Set the repository variable `NPM_TRUSTED_PUBLISHING` to `true` before starting the Release
     workflow. Both token steps are skipped in this mode, so the release does not inject
     `NPM_TOKEN` or write token credentials. Check the publish job and verify each package version
     in npm. `npm whoami` cannot validate OIDC. Only after that successful release, remove the
     environment secret, revoke the old token at npm, and change the package settings to require
     2FA and disallow tokens. If trusted publishing fails during migration, leave the token in
     place while correcting the publisher configuration. npm's CLI requires npm ≥ 11.5.1 and
     Node ≥ 22.14. Use Node 24 if an npm CLI fallback is needed.
3. **GitHub environment `npm`** (Settings → Environments → New environment):
   - Required reviewers: the maintainers who may approve a publish. Consider "Prevent
     self-review".
   - Deployment branches and tags: selected branches → `main` only.
   - Environment secret `NPM_TOKEN`, when you use a token. Keep it an environment secret (not a
     repository secret), so that it is only released after approval.
4. **Actions settings** (Settings → Actions → General → Workflow permissions): enable "Allow
   GitHub Actions to create and approve pull requests", or the version PR cannot be opened.
5. **Optional `RELEASE_PR_TOKEN` secret** (repository). Use a fine-grained PAT or GitHub App token
   with Contents and Pull requests write on this repo if version PR checks should start
   automatically. Without it, a PR created or updated with `GITHUB_TOKEN` can show
   **Approve workflows to run**. A maintainer with write access can start those checks from the
   PR. This is CI approval, not npm publish approval.
   [GitHub workflow trigger rules](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow)
6. **Rulesets.** If tags or `main` are protected by rulesets, allow `github-actions[bot]` to create
   `@mk7s/*` tags and the `changeset-release/main` branch.
7. **Switch releases on:** Settings → Secrets and variables → Actions → Variables →
   `RELEASE_ENABLED` = `true`. Delete it (or set anything else) to pause releases.
8. **PyPI (holochart-py), optional.** After npm publishes, the `pypi-build` job builds the
   Python bridge from the `@mk7s/holochart` tarball just published (`release_build.py`: version
   0.1.0-alpha.N becomes 0.1.0aN, sdist and a wheel from the sdist, `twine check`, an install in a
   fresh environment with `smoke_installed.py`), and `pypi-publish` uploads both with trusted
   publishing. To switch it on:
   - On pypi.org, add a **pending trusted publisher** for the project `holochart-py`: owner
     `holochart`, repository `holochart`, workflow `release.yml`, environment `pypi`. The first
     publish creates the project; no token is ever stored.
   - Create the GitHub environment `pypi` with the same reviewers and branch rule as `npm`.
   - Set the repository variable `PYPI_PUBLISHING` = `true`.

   Without the variable the PyPI jobs are skipped and npm releases are unaffected. CI's Python
   workflow runs the same build from a freshly packed tarball on every push, without uploading.

9. **Container registry.** The render container needs no secret: the workflow pushes it with its own
   token. After the first push, check that the package is public (organization `holochart` →
   Packages → `holochart-render` → Package settings → Change visibility). GitHub creates new
   packages as private by default, and a public one can't be made private again. Until it is
   public, the `publish the render container` job fails with that message; re-run it afterwards.

### If a version PR shows no checks

First confirm the PR includes the intended source changes and package versions. A successful
local rehearsal is not evidence for an older PR. Look for **Approve workflows to run** before
changing the branch. GitHub can show no required checks even when the Actions runs for the PR's
head commit have conclusion `action_required`.

If there is no approval prompt or queued run, CI also accepts manual dispatch on the version
branch. A maintainer can start it with `gh workflow run ci.yml --ref changeset-release/main`.
Confirm that the run is checking the current PR head and that the required checks are green
before merging. This does not approve or start an npm publish.
[GitHub manual run instructions](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)

## First release (0.1.0-alpha.0)

The repository is already in pre mode (`.changeset/pre.json`: `{ "mode": "pre", "tag": "alpha" }`)
with one squashed `minor` changeset for the 14 packages of the first alpha
(`.changeset/initial-release.md`); the geo and graph packages, the 15th and 16th, each have a
changeset of their own and are in the same fixed group. So `pnpm changeset status` shows every
package going `0.0.0 → 0.1.0-alpha.0`. In order:

**Owner, before anything reaches npm**

1. Run the trademark search for "Holochart" (plan.md, backlog decision 5). The npm names can't be
   reused once published.
2. Set up the `mk7s` npm org for the `@mk7s` scope and an npm token (setup steps 1–2). Trusted
   publishing can only be configured on packages that exist, so the first publish uses the token.
   Switch to trusted publishing right after it.
3. Create the `npm` GitHub environment with required reviewers and the `NPM_TOKEN` secret (step 3).
   Do Actions settings, the optional PR token and rulesets (steps 4–6).
4. Set `RELEASE_ENABLED=true` (step 7).

**Release**

5. Merge the branch that carries `pre.json` and `initial-release.md` into `main`. The workflow
   opens `chore(release): version packages (alpha)`.
6. Review the version PR. Every `packages/*/package.json` should be at `0.1.0-alpha.0`, and
   `.changeset/initial-release.md` should have moved to `.changeset/pre/`. Read
   `packages/holochart/CHANGELOG.md`, which becomes the GitHub release notes. Its
   `## 0.1.0-alpha.0` section should have the summary under "Minor Changes". Edit the CHANGELOG in
   the PR if needed, and make sure CI is green.
7. Merge it. The `pack` job's summary should list 16 packages at `0.1.0-alpha.0` with the tag
   `alpha`, and the tarball checks should pass.
8. Approve the `publish to npm` deployment.
9. Verify on npm. `npm view @mk7s/holochart dist-tags` should show `alpha: 0.1.0-alpha.0`. Each
   package page should show the provenance badge ("Built and signed on GitHub Actions"). A clean
   `npm i @mk7s/holochart@alpha three` should work. Check that the git tags and the GitHub
   prerelease exist. npm gives a package that has never been published a `latest` tag on its
   first publish, so `latest` will also point to `0.1.0-alpha.0`. See
   [Dist-tags in pre mode](#dist-tags-in-pre-mode).
10. Check that the CDN URLs work pinned to the exact version:
    `https://cdn.jsdelivr.net/npm/@mk7s/holochart@0.1.0-alpha.0/dist/holochart.iife.min.js` and
    `…/holochart-3d.iife.min.js`. A range like `@0.1` doesn't match prereleases, so it only
    resolves once `0.1.0` is out. The 3D add-on must come from the same version as the main
    script.
11. [Update the docs](#update-the-docs) to the published version.
12. Switch to trusted publishing (setup step 2) and revoke the token.

**Later**

13. Further alphas: merge changesets as usual. Each version PR gives `0.1.0-alpha.1`,
    `-alpha.2`, … Repeat steps 6 to 11 for each.
14. Before the first stable release, leave pre mode (next section).

## Release page-load check

Capture this release's physical-device navigation timings using the
[page-load runbook](../perf/page-load-release.md). Keep the release artifacts, raw samples, and
device and network metadata together. If a device is unavailable, leave its measurements blank.

## Pre mode

`.changeset/pre.json` puts Changesets in pre mode. Versions become `<next>-<tag>.<n>`: the first
`minor` from `0.0.0` is `0.1.0-alpha.0`, and further changesets give `0.1.0-alpha.1`, and so on.
The fixed group keeps one counter. Changesets v3 keeps no `initialVersions` or consumed-changeset
list in `pre.json`. Instead, `changeset version` moves consumed changesets to `.changeset/pre/`.

- **Enter** (done for 0.1.0): `pnpm changeset pre enter alpha` in a PR, plus a changeset.
- **Exit** before the first stable release: run `pnpm changeset pre exit` in a PR (it sets
  `"mode": "exit"`). The next version PR then releases `0.1.0`, using every changeset in
  `.changeset/pre/` plus the pending ones as the `0.1.0` changelog. Prune or rewrite
  `.changeset/pre/` in that PR, so the stable notes say what changed since `0.0.0` and not every
  alpha step. After that version PR, `pre.json` and `.changeset/pre/` are gone. Use another tag
  later (`pnpm changeset pre enter beta`) for beta releases.

### Dist-tags in pre mode

`changeset pack` gives each release a dist-tag. The pre tag (`alpha`) applies to a package that
has never been published, or that has had a stable release. For a package whose published
versions are all prereleases of the current tag and which already has a `latest` tag, the
dist-tag is `latest`. Together with npm's rule that a new package's first version also becomes
`latest`:

- `0.1.0-alpha.0` is published with `--tag alpha`, and npm also points `latest` at it.
- Later alphas also go to `alpha`, because the `0.0.0-stage` placeholder counts as a prerelease of
  another tag. `latest` stays where it was: after `0.1.0-alpha.2` it was still `0.1.0-alpha.0` for the
  16 older packages, and `0.1.0-alpha.2` for the three published for the first time.
- From the first stable release on, `latest` only points at stable versions, and prereleases go
  to their tag (the policy in [versioning.md](versioning.md#before-10)).

Tell users to install `@alpha` until `0.1.0`. To keep `alpha` current as well, run
`npm dist-tag add @mk7s/<pkg>@<version> alpha` for each package after a later alpha publishes.
Trusted publishing can also manage dist-tags, but the permission is opt-in.

## Provenance and trust

The publish job has `id-token: write` and sets `PNPM_CONFIG_PROVENANCE=true`, and every package
has `publishConfig.provenance: true`. So pnpm 11 attaches a Sigstore provenance attestation,
which requires the repository to be public. Trusted publishing adds provenance automatically.
Keep publishing with provenance: pnpm 11 refuses to install a version whose trust evidence is
weaker than earlier versions' (`TRUST_DOWNGRADE`), so one publish without it would break installs
for pnpm users.

## Update the docs

The docs keep installing the previous version until you do this, after every release:

1. Test the published packages: a clean `npm install @mk7s/holochart@<version> three@<tested>` that
   builds and draws a 2D chart, a 3D chart and a map, and a page with the jsDelivr script tag.
2. In `apps/docs/.vitepress/release-state.ts`, set `npm.version`, `threeInstallTarget` and the date
   and result of that test. This is the only place to type a version.
3. Run `pnpm --filter @mk7s/holochart-docs gen:release`. It fills the version into the install
   commands, CDN links and container commands of the docs, the README, the agent skill and its
   plugin.
4. Test the published container, which this command pulls:
   `node deploy/render/smoke-container.mjs ghcr.io/holochart/holochart-render:<version>`.
5. Open a pull request with the result.

"Ships in" marks and the notice about unreleased features disappear by themselves.
`lint:pages` fails in CI when a pinned version differs from `release-state.ts`, and the weekly
"External links" workflow fails when npm has a newer version than `release-state.ts` names. A page
that must keep an older version, such as a dated measurement, has `<!-- keep-version -->` in that
paragraph (`apps/docs/scripts/gen-versions.ts` lists what counts as a pin).

The changelog and migration pages need no edit: the docs build writes them from the changesets and
the packages' `CHANGELOG.md` files (`gen:changelog`).

## When something goes wrong

- **Publish failed part-way:** fix the cause and re-run the `publish to npm` job. Versions already
  on npm fail with "cannot publish over". If that blocks the rest, re-run the whole workflow so
  `pack` recomputes the plan.
- **Bad release:** never unpublish. Publish a fixed version and deprecate the bad version of each
  package (`npm deprecate @mk7s/<pkg>@<bad> "<reason>"`). If needed, point the tag back at the last
  good version (`npm dist-tag add @mk7s/<pkg>@<good> <tag>`).
- **GitHub release missing:** the tags are pushed before it, so create it by hand from the tag.
