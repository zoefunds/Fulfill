# Public repository release

On December 28, 2026, the owner explicitly authorized scanning the repository and Git history, then making zoefunds/Fulfill public. This supersedes the earlier private-visibility instruction. GitHub CLI confirmed PUBLIC after the visibility change. No hackathon entry was submitted.

## Scan scope and result

Before publication, fetched origin branches and tags. Gitleaks 8.30.1 scanned all 134 reachable commits using `--all --full-history`, its default rules, an empty ignore file and `--ignore-gitleaks-allow`. A separate scan inspected the exported tracked HEAD tree. Reports were redacted and kept outside the repository.

The history scan returned five generic-api-key matches; the current tree returned two. Each was reviewed and identified as a public Stellar contract address, including the Circle testnet USDC SAC, rather than a credential. Additional pattern checks inspected all 729 reachable historical blobs for Stellar secret seeds, private-key PEM headers and assigned 64-hex private/secret keys; no matches were found. No credential was detected and no history rewrite was necessary.

Scope is the fetched reachable Git history and tracked current source. This is not a guarantee that every possible secret format can be detected, nor an audit of local ignored files, external service settings or unreachable server-side objects. Local signing credentials were not published. Earlier evidence describing a private repository records its historical state and is superseded by this publication record.
