# Release workflow / リリース手順

[The app release workflow](../.github/workflows/release.yml) is separate from GitHub Pages and Cloudflare previews. This repository is configured for `ttomohisa/htmlapps-dual-video-player`. An eligible merge to `main` with versioned notes triggers automatic release validation and publication.

1. In `app.config.json`, set `repository.owner` and `repository.name` to the actual GitHub names. Use a stable `version` in `X.Y.Z` form (e.g. `1.0.0`, no leading zeros, prerelease or build suffix). Use lowercase ASCII letters and digits for `slug`, with single hyphens between groups, e.g. `dual-video-player`. Release checks are stricter than the JSON schema.
2. For each release, bump the version and add non-empty `docs/releases/vX.Y.Z.md` with the changes, checks and known limitations. Keep both standalone builds enabled and their output paths relative to and inside the checkout. Update the changelog and both READMEs as needed.
3. Review the PR build and tests. Keep the layout, playback and translation tests active in both validation workflows. PR validation is read-only. Leave merging to the owner.
4. Changes to `app.config.json`, `docs/releases/**`, either release script or the workflow itself trigger validation on PRs to `main` and pushes to `main`. For a configured release, Windows builds the app, runs unit tests and checks Chromium and Firefox. Ubuntu verifies `SHA256SUMS` on that package and runs WebKit against the same two HTML files. Windows WebKit cannot decode the local Blob URL test videos. Publication requires both jobs to pass.
5. Only on `main`, a separate job verifies the tested commit, version, notes and asset hashes. It creates the tag at that commit, uploads all three assets to a draft and publishes it. It skips published releases and refuses to move a tag or publish a draft with unexpected assets. Retry an interrupted draft by rerunning the failed workflow on the same commit.

**Missing notes:** The workflow runs build and unit checks first. With matching repository names, it checks the stable version **before** looking for notes. An invalid version fails even without notes. With valid settings and no notes file, a PR or push skips the release workflow’s browser checks, packaging and publication. A manual run on `main` with matching repository names requires the file. An existing but empty file fails packaging. A manual run can publish a configured, unpublished version.

## 日本語

[アプリのリリース](../.github/workflows/release.yml)はGitHub PagesやCloudflareのプレビューとは別です。このリポジトリは `ttomohisa/htmlapps-dual-video-player` として設定されています。バージョン別のリリースノートがあり、対象の変更が `main` にマージされると、自動で検証と公開が行われます。

1. `app.config.json` の `repository.owner` と `repository.name` に実際のGitHubの所有者名とリポジトリ名を設定します。`version` は安定版の `X.Y.Z` 形式（例：`1.0.0`）です。各数値の先頭に余分なゼロを付けず、プレリリースやビルド情報も付けません。`slug` は半角英小文字と数字を使い、`dual-video-player` のように単語をハイフン1つでつなぎます。リリース時の検査はJSONスキーマより厳しくなっています。
2. リリースごとにバージョンを上げ、`docs/releases/vX.Y.Z.md` に変更内容・検証結果・既知の制約を書きます。通常版と自己展開版を両方とも有効にし、出力先はリポジトリ内の相対パスで指定します。必要に応じて変更履歴と日英READMEも更新します。
3. PRでビルドとテストの結果を確認します。両方の検証ワークフローでレイアウト・再生・翻訳のテストを実行します。PRでの検証は読み取り専用です。マージは所有者が行います。
4. `app.config.json`、`docs/releases/**`、リリース用スクリプトのどちらか、またはワークフロー自体を変更すると、`main` 向けPRと `main` へのpushで検証が始まります。公開設定が揃うと、Windowsでビルド、単体テスト、Chromium・Firefoxでの検査を行います。Windows版WebKitはテスト動画のBlob URLを再生できないため、Ubuntuで配布物の `SHA256SUMS` を照合し、同じ2種類のHTMLをWebKitで検査します。公開には両ジョブの成功が必要です。
5. `main` でのみ、別ジョブが対象コミット、バージョン、ノート、ファイルのハッシュを照合します。検証済みのコミットにタグを付け、下書きに3ファイルを添付してから公開します。公開済みReleaseは変更せず、別コミットのタグは移動しません。想定外の添付物がある下書きは公開しません。途中で止まった場合は、同じコミットで失敗したワークフローを再実行します。

**ノートがない場合：** まずビルドと単体テストを行います。所有者名とリポジトリ名が一致すると、ノートの有無より先にバージョンを検査します。形式が不正ならノートがなくてもエラーです。設定が正しく、ファイルが未作成の場合は、PRとpushではリリース用のブラウザー検査・パッケージ作成・公開をスキップします。実際のリポジトリ名と所有者名を設定して `main` から手動実行する場合はノートが必須です。空ファイルはパッケージ作成時にエラーになります。設定済みの未公開バージョンは手動実行でも公開できます。

## Release constraints and verification / 公開条件と検証

The [release tests](../tests/release.test.cjs) use a mock GitHub API. They do not verify the target repository’s permissions or create a real release.

[リリーステスト](../tests/release.test.cjs)ではGitHub APIを模擬しています。実際の公開権限の確認やReleaseの作成は行いません。
