# Holochart governance

Holochart is an open-source project maintained by the repository's [code owners](.github/CODEOWNERS).
Maintainers review contributions, set release scope, and are responsible for approving releases.
Contributors can propose changes through an issue or pull request. Substantial design decisions
belong in an [architecture decision record](docs/adr/) so the rationale stays with the code.
Use the [contribution guide](CONTRIBUTING.md) for the review process and the
[code of conduct](CODE_OF_CONDUCT.md) for participation expectations.

## Release cadence

Releases are readiness-based. During alpha, maintainers batch reviewed changes into coordinated
prereleases and publish a candidate after the required checks and release approval. There is no
fixed publication date. Once stable, breaking changes wait for a major release, features ship in
minor releases, and fixes can ship separately as patches. Urgent security fixes do not have to wait
for the next feature release. See the [versioning policy](docs/release/versioning.md) and
[release process](docs/release/releasing.md).

Only the newest minor line receives fixes before 1.0. From 1.0, the previous major receives
critical and security fixes for six months after the next major is released. See
[Support](SUPPORT.md) for where to ask for help.
