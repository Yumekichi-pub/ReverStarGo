# ReverStarGo — 作業メモ

六角星盤でリバーシと囲碁を融合したボードゲーム（1989年考案）。
GitHub Pages で公開（`main` ブランチ＝本番）。Google Play: `com.yumekichi.reverstargo`

---

## ✅ 済んだこと

### 2026-12-26 — ホームページに「棋譜表記法」のページを新設

`RSG_HP/notation.html` と `RSG_HP/en/notation.html` を**新規作成**。
盤面図は**その場で SVG を描く**ので画像ファイルは不要。
マスのラベルは `js/config.js` の `ALL_CELLS` / `CELL_LABELS` と同一内容を
コピーしている（**アプリ側を直したらこの2ファイルも直すこと**）。
読み方の説明文はアプリの `#notation-map-modal` と同じ文面にそろえた。

あわせて**棋譜そのものの案内**も追加した（それまでホームページには
「棋譜」という語が1か所も無かった）。

| 場所 | 追加したもの |
|---|---|
| `features.html` / `en/features.html` | 節「対局を残す」/「Keep Your Games」＋ `info-card#kifu` |
| `guide.html` / `en/guide.html` | tip-box「📋 対局を見かえす」 |
| `index.html` / `en/index.html` | 「もっと詳しく」に「📊 棋譜表記法」ボタン |
| 既存12ページ（`privacy.html` 以外） | フッターナビに「棋譜表記法」/「Notation」 |

さらに**修行コース（大宇宙の修行部屋）の案内**も追加した。

| 場所 | 追加したもの |
|---|---|
| `features.html` / `en/features.html` | 節「修行コース」/「Training Course」＋ `info-card#training` ＋ 2モードの解説 |
| `ranks.html` / `en/ranks.html` | `info-card#training` ＋ 太陽系9段階・銀河系9段階の表 |

修行ランクは `js/training.js` の `TRAINING_SUN_RANKS` /
`TRAINING_GALAXY_RANKS` と**同じ内容**（36項目を機械的に突き合わせ済み）。
HP サーバーに `cosmo/` は無いので**アイコン画像は使っていない**。

ヘッダーの横並びナビは混むので触っていない。
文面はアプリの棋譜ヘルプ（`#kifu-help-popup`）と
修行モード説明（`showTrainingModeHelp`）と同じ内容にそろえた。
**アプリ本体は変更していない**ので版数は据え置き。

> 経緯：棋譜表記法はアプリには元から入っていた（棋譜一覧 →「？」→
> 「📊 棋譜の表記法（マスのラベル）を見る」）が、ホームページには
> **「棋譜」という語が1か所も無かった**。`_pages/notation.html` だけが
> どこからもリンクされずに `play.reverstargo.com/_pages/` で見られる状態だった。

### 2026-12-23 / v160 — 旧用語「昇格試験 / exam」の掃除（修正完了）

「ランクアップマッチ / Rank-Up Match」に統一した。**全21か所**。

| 場所 | 件数 |
|---|---|
| アプリ `index.html` / `en/index.html` | 各2 |
| `RSG_HP/rules.html` | 1 |
| `RSG_HP/en/ranks.html` | 10 |
| `RSG_HP/en/rules.html` | 3 |
| `RSG_HP/en/features.html` / `index.html` / `guide.html` | 各1 |

英語のランク表は、アプリ本体（`en/js/config.js` の `condition`）と同じ
`Win Best of 5` / `Win RM Best of 5` 形式にそろえた。

> **表記は `Rank-Up Match`（大文字）が正式。** 小文字の `rank-up match` は使わない。
> `premium-monitor_ver/index.html` 729, 1025 には旧用語が残っているが、
> たたむ予定なので意図的に触っていない。

⚠ 公開状況（`main` への反映・WADAX へのアップロード）は
`git log origin/main` と実際のサイトで確かめること。このファイルには書いていない。

---

## 🟡 保留中

- **`premium-monitor_ver/` をたたむ** — 🟢 **着手してよい状態になった。**

  経緯：2026-12-23 11:53 に夢吉さんからザラメさんへ連絡 →
  **2026-12-24 06:29、ザラメさんから「移し終わりました！」と返事。**
  「ランクが正しく引き継がれており、対戦もしてみましたが特に問題ない」
  とのこと。**待ち条件はこれで解消。**

  ただし**実際にたたむのは夢吉さんの指示を待つこと。** 手順の案：
  `premium-monitor_ver/` を削除 →（必要なら）旧 URL に公開版への
  案内ページを置く → `main` へ反映。ザラメさんが旧 URL をブックマークや
  ホーム画面に残している可能性があるので、いきなり 404 にしない方がよい。

  公開版 v160 / プレミアム Premium-v155 で、すでに公開版のほうが新しい。
  画面構成（`id="setup-*"`）も読み込む JS も**両者に差がないことを確認済み**
  （2026-12-23）。つまり公開版はモニター版の機能をすべて含んでいる。

- **ランク31〜40（ゼウスの先）** — ⏸ **当面着手しない。**
  2026-12-23 時点で夢吉さんは **VoiVoicee に注力中**。ReverStarGo は
  「時々戦っているぐらい」とのこと。**再開は夢吉さんの合図を待つ。**
  こちらから進捗を聞いたり、作業を始めたりしないこと。

  （内容のメモ）新 CPU レベル2つ（読み深さ 7 / 8）＋「新しい扉が開く」
  演出、5個ずつ2段。命名案 A（全ギリシャ）/ B（全東洋）/ 折衷 を検討中。
  アイコン `icon/31.png`〜`icon/40.png` が10枚必要。
  速度対策は「初手ランダム＋CPU 白番の定石記憶」で合意済み。

---

## 作業のルール

1. **push は夢吉さんが「公開してください」と言うまで待つ。**
   作業ブランチ `claude/practical-ride-temdL` へのコミットは随時でよいが、
   `main` への反映（＝本番公開）は必ず指示を待つこと。

2. **ホームページ（`RSG_HP/`）は push しただけでは公開されない。**
   WADAX のファイルマネージャーから夢吉さんが手作業でアップロードする。
   **必ず ZIP を作って渡すこと。「push したので終わりました」は禁止。**
   ZIP は展開するとその場で上書きされる形（余計なフォルダで包まない）。
   詳細は `RSG_HP/README.md`。

3. **`RSG_HP/` には画像が入っていない。**
   まっさらな場所に展開すると画像が出ないので、
   「今あるフォルダに**上書き**展開してください」と必ず添える。
   ブラウザで開いたときの画像 404 は異常ではない。

4. **改行コードはファイルごとに保つ**（`io.open(..., newline='')` など）。

   | | CRLF | LF |
   |---|---|---|
   | `RSG_HP/` 直下 | `privacy.html` 以外すべて | `privacy.html` |
   | `RSG_HP/en/` | `index.html` だけ | それ以外すべて |
   | アプリ本体（`index.html` `en/` `js/`） | — | すべて |

5. **英語版のコードコメントは日本語のまま。** 翻訳するのは画面に出る文字列だけ。

6. **レベル名は `js/config.js` の `LEVEL_NAMES` が正。**
   HTML のレベルボタンの文字は `js/settings.js` の `updateLevelButtons()` が
   起動時に上書きするので、HTML 側だけ見ても実際の表示は分からない。
   日本語：入門 / 初級 / 中級 / 上級 / 強敵 / MAX / FINAL
   英語：Entry / Beginner / Intermediate / Advanced / Formidable / MAX / FINAL

7. **Service Worker はすべてネットワーク優先**なので、ファイルを足しても
   `ASSETS` 配列を触る必要はない。キャッシュ名のバージョンだけ上げる。

8. **用語を探すときは大文字小文字を区別しない**（`grep -rni exam`）。
   2026-12-21 に `Exam` だけ検索して小文字の16か所を見落とした。
   ただし**変数名は直さないこと**（`trainingExam` `PROMOTION_EXAM_KEY`
   `startPromotionExam` `examGameActive` など。日本語コメントの
   「昇格試験」もそのままでよい）。

9. **ローカルで `file://` 開きするとアプリの言語リダイレクトが誤作動する。**
   `index.html` 冒頭のリダイレクトは `location.pathname` が `/en/` かどうかで
   判定するため、`file:///home/.../en/index.html` だと英語版が `file:///en/` へ
   飛んでしまう。動作確認はリポジトリ直下で `python3 -m http.server` を立てて
   `http://127.0.0.1:PORT/` と `/en/` を開くこと（本番と同じパス構成になる）。
