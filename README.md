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
      - uses: actions/checkout@v7 # for flagsmith.json
      - uses: Flagsmith/setup-cli@v1
      - run: flagsmith auth status
```

<!-- x-release-please-end -->

The token is exchanged against your organisation's [trust relationships](https://docs.flagsmith.com/integrating-with-flagsmith/flagsmith-api-overview/management-api/authentication#oidc-trust-relationships). The action reads the organisation and API URL the same way the CLI does, so with a `flagsmith.json` committed (run [`flagsmith init`](https://docs.flagsmith.com/integrating-with-flagsmith/CLI#quickstart) to create one), it needs no inputs. Without one, set the organisation ID:

<!-- x-release-please-start-major -->

```yaml
- uses: Flagsmith/setup-cli@v1
  with:
    organisation: 12345 # your organisation ID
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

| Input          | Default                                                                      | Description                                                                                         |
| -------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `api-url`      | `FLAGSMITH_API_URL`, then `flagsmith.json`, then `https://api.flagsmith.com` | Flagsmith API base URL. Set this for self-hosted instances without a `flagsmith.json`.              |
| `audience`     | `https://github.com/OWNER`                                                   | Deprecated. Only used by exchanges without an organisation.                                         |
| `cli-version`  | `latest`                                                                     | CLI version to install, e.g. `v2.0.0`.                                                              |
| `organisation` | `FLAGSMITH_ORGANISATION`, then `flagsmith.json`                              | Organisation ID. The token is requested for `api-url`, and matched against its trust relationships. |

## When the action skips authentication

The action always installs the CLI, but may skip authentication if:

- the run is a pull request from a fork.
- the job has no `id-token: write` permission.
- the job already carries a credential the CLI would use for this `api-url` (`FLAGSMITH_API_KEY` or `FLAGSMITH_ACCESS_TOKEN`, scoped to provided `api-url`).

## After the action runs

The API URL and the exchanged access token are exported to the job environment, where the CLI picks them up.

The CLI binary is added to `PATH` via `GITHUB_PATH`, and cached in the runner tool cache by version and architecture.

## Development

```sh
npm ci
npm test        # unit tests
npm run all     # typecheck, test, and rebuild dist/
```
