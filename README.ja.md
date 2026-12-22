# 動画を並べて再生

端末にある2本の動画を同時に再生し、同じ瞬間を基準に前後の動きを見比べられる Browser Kitty のアプリです。

[English](README.md) · [通常版HTML](dual-video-player.html) · [スマートフォンの画面](assets/screenshot-mobile.png)

![ボールが床に触れる瞬間をそろえ、1.50秒後の跳ね方を左右に並べて比較した画面](assets/screenshot.png)

## できること

- 2本を同時に再生、一時停止、移動。速度は0.25、0.5、1、2倍、音声はA、B、消音から選べます。
- 自動配置、左右、上下の切り替え、表示順の入れ替え、2本まとめての全画面表示に対応。縦横が違っても映像全体を表示します。
- それぞれの動画を単独再生し、0.05秒ずつ調整できます。基準を決めたら、その少し前から見直したり、指定した区間を繰り返したりできます。

## 使い方

1. **動画を選択** で2本を開き、**同時再生** を押します。A・Bに1本ずつ入れることもできます。パソコンではドラッグ＆ドロップ、スマートフォンでは **ファイルから選択** も使えます。
2. 撮影開始が違う場合は **位置合わせ** を押します。たとえば、ボールが床に触れる場面でAを12.40秒、Bを3.20秒に止め、**ここでそろえる** を押します。
3. **2秒前から再生** でAの10.40秒、Bの1.20秒から見直せます。**基準に戻る** でそろえた場面に戻ります。共通バーには両方の映像がある範囲だけが表示され、片方の末尾で両方が止まります。
4. **区間リピート** を開き、バーを動かして **ここから** と **ここまで** を0.3秒以上離して指定し、**繰り返す** をオンにします。区間外へ移動するとリピートはオフになり、指定した区間は残ります。

各動画の「…」から選び直しや取り外しができます。動画を変更すると基準と区間が消えます。基準だけを変更した場合は、直後に **元に戻す** を押すと前の設定を復元できます。

操作部にフォーカスがないとき、スペースで再生・停止、左右キーで1秒移動できます。Escでメニューを閉じる、位置合わせをキャンセルする、または拡大表示を終了できます。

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

`dist/index.html` と、その通常版と同一の `dual-video-player.html`、自己展開版の `dist/index.self-extract.html` が生成されます。テストにはNode.jsとPlaywrightを使います。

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
