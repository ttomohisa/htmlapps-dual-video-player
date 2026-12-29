# Security Policy

## Supported version

Security fixes target the latest version on the default branch.

## Reporting a vulnerability

Do not publish sensitive vulnerability details in a public issue. Use the repository owner's private security reporting channel when available.

Include:

- Affected commit or version.
- Reproduction steps.
- Expected and actual behavior.
- Security impact.
- A minimal test file when file parsing is involved.

## Trust model

Dual Video Player is a static browser application. No backend, telemetry, library CDN or network API is required. Both HTML variants block connections with `connect-src 'none'`. The footer links to GitHub only when activated.

- Local files are passed to the browser's media decoder via temporary Blob URLs. The app reads media metadata, rejects empty and unplayable files, and revokes obsolete URLs. During replacement, temporary muted videos use local Blob URLs until the first frames are ready. Canceling or failing a replacement releases those temporary URLs. The app neither uploads nor rewrites the files.
- Filenames are displayed as plain text. Only the display language is eligible for local storage. Playback positions, sync points, marks and filenames stay in the current page.
- Comparison images use only the current decoded frames. The app omits controls and source filenames. Only an explicit save starts a local PNG download. The name is editable, sanitized for common file systems and given a single `.png` suffix. The temporary preview is cleared on cancel or source replacement. A generation check discards obsolete encoder results.
- Images are limited to 3,840 pixels per edge and 8,294,400 pixels in total. As with any screenshot, anything visible in a video can appear in the saved image.
- Use an updated browser to process untrusted media. Large files and high-resolution video can still exhaust decoder resources. On a playback failure, use a known-good clip or a lower-resolution copy.
- The built-in practice clips and poster come from `assets/sample/` and are embedded during the build. Opening the sample is only available with no user files selected. The same media decoder and temporary URL cleanup handle local and sample files.
- The application has no third-party runtime code. Playwright and the synthetic videos in `tests/media/` are development tools and fixtures.

A downloaded HTML file contains executable code. Obtain it from a trusted source and compare release files with their published SHA-256 hashes.

## Dependency review

Before adding or upgrading a package:

- Confirm the package identity and exact version.
- Review the scheduled dependency Issue; never treat an available update as an automatic approval to upgrade.
- Review its license and required notices.
- Inspect the browser bundle and package scripts.
- Confirm every runtime support asset is embedded.
- Refresh the selected lock entry with the dependency scripts; never hand-edit a lock hash to bypass a mismatch.
- Rebuild with a clean cache.
- Test with the network disabled.

Release publishing is main-only after read-only validation. Unexpected draft assets, mismatched notes, incorrect hashes and mismatched tags must fail closed.
