# `Flagsmith/setup-cli`

Install the [Flagsmith CLI](https://github.com/Flagsmith/flagsmith-cli) in a GitHub Actions job, and authenticate it without storing a secret.

## Usage

<!-- x-release-please-start-major -->

```yaml
jobs:
  flagsmith:
    runs-on: ubuntu-latest
    permissions:
      id-token: write # required for the token exchange
      contents: read
    steps:
      - uses: Flagsmith/setup-cli@v1
      - run: flagsmith auth status
```

<!-- x-release-please-end -->

Or, with a static key:

<!-- x-release-please-start-major -->

```yaml
jobs:
  flagsmith:
    runs-on: ubuntu-latest
    env:
      FLAGSMITH_API_KEY: ${{ secrets.FLAGSMITH_API_KEY }}
    steps:
      # Installs the CLI and skips the token exchange:
      - uses: Flagsmith/setup-cli@v1
      - run: flagsmith flags list # uses your key
```

<!-- x-release-please-end -->

## Inputs

| Input            | Default                     | Description                                                                                            |
| ---------------- | --------------------------- | ------------------------------------------------------------------------------------------------------ |
| `api-url`        | `https://api.flagsmith.com` | Flagsmith API base URL. Set this for self-hosted instances.                                            |
| `audience`       | `https://github.com/OWNER`  | The `aud` claim to request. Only set this if your Flagsmith trust relationship uses a custom audience. |
| `cli-version`    | `latest`                    | CLI version to install, e.g. `v2.0.0`.                                                                 |
| `self-flags`     | `true`                      | Fetch the CLI's own feature flags after installing it. `false` turns them off for the job.             |
| `self-telemetry` | `true`                      | Send the CLI's queued usage telemetry when the job ends. `false` turns telemetry off for the job.      |

## When the action skips authentication

The action always installs the CLI, but may skip authentication if:

- the run is a pull request from a fork.
- the job has no `id-token: write` permission.
- the job already carries a credential the CLI would use for this `api-url` (`FLAGSMITH_API_KEY` or `FLAGSMITH_ACCESS_TOKEN`, scoped to provided `api-url`).

## After the action runs

The API URL and the exchanged access token are exported to the job environment, where the CLI picks them up.

The CLI binary is added to `PATH` via `GITHUB_PATH`, and cached in the runner tool cache by version and architecture.

The action tries to fetch the CLI's own feature flags right after installing it, so the job's commands don't run on their defaults. When the job ends, the action sends the usage telemetry its commands queued, before the runner cleans up. See the CLI's [Feature flags](https://github.com/Flagsmith/flagsmith-cli#feature-flags) and [Telemetry](https://github.com/Flagsmith/flagsmith-cli#telemetry) for what it sends; `DO_NOT_TRACK=1` turns both off too.

## Development

```sh
npm ci
npm test        # unit tests
npm run all     # typecheck, test, and rebuild dist/
```
