# 動画を並べて再生

2本の動画を一緒に再生し、撮り始めが違う映像でも同じ場面をそろえて見比べられます。

[English](README.md) · [通常版HTML](dual-video-player.html) · [スマートフォンの画面](assets/screenshot-mobile.png)

![ボールが床に触れる瞬間をそろえ、1.50秒後の跳ね方を左右に並べて比較した画面](assets/screenshot.png)

## できること

- どちらの映像を押しても、2本が一緒に再生・一時停止します。丸い矢印で1秒ずつ移動できます。
- スピーカーを押すとその動画の音に切り替わり、もう一度押すと消音になります。再生速度は0.25、0.5、1、2倍から選べます。
- 横長・縦長の映像に合わせて自動で並べます。左右・上下の指定、入れ替え、2本まとめての全画面表示もできます。

## 使い方

**まず試すには**、[通常版HTML](dual-video-player.html) を保存して開き、**サンプルで試す** → **同時再生** を押します。ボールが床に当たった後の跳ね方を見比べてみてください。

1. **動画を選ぶ** で2本を開きます。1本だけ選んだら **もう1本を選ぶ** を押します。パソコンでは2本まとめてドロップできます。スマートフォンで動画が見つからないときは **ファイルから選択** を使います。
2. **同時再生** か映像を押します。下のバーで両方の再生位置を動かせます。どちらかが終わると2本とも止まります。
3. 撮り始めが違う場合は **位置合わせ** を押し、同じ場面で1本ずつ止めます。0.05秒ずつ動かすボタンは長押しもできます。動画の上の時刻を押すと、秒数や `1:02.5` のような時刻を直接入力できます。
4. **ここでそろえる** で基準を決めます。たとえば、長さの違う動画でAの12.40秒とBの3.20秒をそろえると、**2秒前から再生** はAの10.40秒とBの1.20秒から始まります。**基準に戻る** でその場面に戻れます。
5. **区間リピート** で、繰り返したい場面の最初に **ここから**、最後に **ここまで** を押します。0.3秒以上あれば自動でリピートがオンになります。区間外へ移動するとオフになり、**繰り返す** で同じ区間に戻れます。

各動画の「…」から片方または両方を変更できます。動画を替えると基準と区間が消えます。位置合わせの変更は、直後の **元に戻す** で取り消せます。ボタンが出ている間は Ctrl+Z（Macは⌘Z）も使えます。

キーボードではスペースで再生・停止、左右キーで1秒移動できます。位置合わせ中は各バーの左右キーで0.05秒ずつ動かせます。Escでメニューを閉じる、位置合わせをキャンセルする、または拡大表示を終了できます。

## プライバシー

動画やファイル名を外部に送らず、元ファイルも変更しません。保存するのは表示言語だけです。再読み込みすると選択した動画や再生位置、基準、区間は消えます。

## 対応環境と制約

- 現行のブラウザーで再生と位置移動ができ、長さの分かる動画が対象です。MP4・MOV・WebMなどは端末とコーデックに依存します。開けないときはMP4（H.264）をお試しください。
- 2本の同時再生が難しい場合は、消音や低解像度の動画を試してください。全画面表示に対応しない場合はページ内で拡大します。タブを離れると再生は止まります。
- フレーム単位の同期は保証されません。動作の速さや編集が違う場合は、別の場面で再度そろえてください。動画の合成や書き出しには対応していません。

## オフラインで使う

[通常版HTML](dual-video-player.html) をダウンロードし、ブラウザーで直接開きます。サーバーやインストールは不要です。自己展開版はブラウザーの `DecompressionStream` を使います。展開できない場合は通常版をお使いください。

## 開発

[仕様](APP_SPEC.md) · [オフライン確認手順](VERIFY_OFFLINE.md) · [リリース手順](docs/RELEASING.md)

`src/index.template.html` と `app.config.json` を編集し、Windowsでは `build-standalone.bat`、PowerShellでは次のコマンドを実行します。

```powershell
./scripts/check-powershell-syntax.ps1
./scripts/check-repository.ps1
```

`dist/index.html` と、その通常版と同一の `dual-video-player.html`、自己展開版の `dist/index.self-extract.html` が生成されます。サンプルの動画とプレビューは `assets/sample/` からビルド時に埋め込まれます。テストにはNode.jsとPlaywrightを使います。

```powershell
node --test tests/*.test.*
npm install --no-save --no-package-lock --ignore-scripts playwright@1.58.2
npx playwright install chromium firefox webkit
foreach ($engine in 'chromium','firefox','webkit') {
  $env:BK_BROWSER = $engine
  node tests/starter-layout.browser.cjs
  node tests/starter-behavior.browser.cjs
  node tests/components.browser.cjs
}
```

CIではWindowsでChromiumとFirefoxを検証し、同じ成果物をUbuntuのWebKitで検証します。Windows版WebKitではテスト動画のBlob URLを読み込めません。Linuxでは `npx playwright install --with-deps webkit` で再生に必要なパッケージを導入できます。

## ライセンス

[MIT License](LICENSE) · [サードパーティーに関する記載](THIRD_PARTY_NOTICES.md)
