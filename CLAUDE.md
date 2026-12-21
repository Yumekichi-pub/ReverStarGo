# ReverStarGo — 作業メモ

六角星盤でリバーシと囲碁を融合したボードゲーム（1989年考案）。
GitHub Pages で公開（`main` ブランチ＝本番）。Google Play: `com.yumekichi.reverstargo`

---

## 🔴 次回やること（2026-12-21 時点・夢吉さんと合意済み）

### 旧用語「昇格試験 / exam」の掃除

「昇格試験」は**ランクアップマッチ**に名前が変わったのに、古い言い方があちこちに残っている。

2026-12-21 に `RSG_HP/en/ranks.html` の**レベル解放欄だけ先に修正済み**
（`*Exam` → `*Rank-Up Match` の5行。公開・アップロード済み）。**残りは未着手。**

| 場所 | 行 | 件数 | 内容 |
|---|---|---|---|
| `index.html` | 736, 1014 | 2 | 「その対局は**試験**には数えません」 |
| `en/index.html` | 731, 1009 | 2 | "not counted towards the **exam**" |
| `RSG_HP/rules.html` | 163 | 1 | 「その対局は**試験**には数えません」 |
| `RSG_HP/en/ranks.html` | 7, 85, 88, 92, 97, 102, 103, 107, 108, 146 | 10 | 表の "Best of 5 **exam**" ほか、meta、RM 適用範囲 |
| `RSG_HP/en/rules.html` | 136, 158, 161 | 3 | 適用範囲・試験カウント・通算20勝 |
| `RSG_HP/en/features.html` | 178 | 1 | "Pass promotion **exams**" |
| `RSG_HP/en/index.html` | 438 | 1 | "30 ranks, promotion **exams**" |
| `RSG_HP/en/guide.html` | 117 | 1 | "stronger CPU levels and promotion **exams**" |

`premium-monitor_ver/index.html` 729, 1025 にもあるが、**たたむ予定なので手を入れない**。

#### 直し方

日本語：「その対局は**試験**には数えません」→「その対局は**ランクアップマッチ**には数えません」

英語の表は、**アプリ本体（`en/js/config.js` の `condition`）と同じ言い方**にそろえる：

| 今 | 後 |
|---|---|
| `Best of 5 exam` | `Win Best of 5` |
| `Best of 7 exam` | `Win Best of 7` |
| `Best of 5 RM exam` | `Win RM Best of 5` |
| `Best of 7 RM exam` | `Win RM Best of 7` |
| `Best of 15 RM exam` | `Win RM Best of 15` |
| `Best of 11 RM exam` | `Win RM Best of 11` |
| `Best of 21 RM exam` | `Win RM Best of 21` |

文章中の `promotion exams` / `rank-up exams` → `rank-up matches`

> ⚠ **検索は必ず大文字小文字を区別せずに**（`grep -rni exam`）。
> 2026-12-21 に `Exam` だけ探して小文字の16か所を見落とした。
> **変数名は直さないこと**（`trainingExam` `PROMOTION_EXAM_KEY` `startPromotionExam`
> `examGameActive` など。日本語コメントの「昇格試験」もそのままでよい）。

#### 作業後に必要なこと

- アプリは **v160** にバージョンを上げる（`index.html` / `en/index.html` /
  `sw.js` / `en/sw.js` の4か所。`premium-monitor_ver` は据え置き）
- ホームページは ZIP を作って夢吉さんに渡す（日本語1ファイル＋英語5ファイル）

---

## 🟡 保留中

- **`premium-monitor_ver/` をたたむ** — ザラメさんの確認待ち。
  確認が取れるまで**着手しない**（夢吉さんから明示の指示あり）。
- **ランク31〜40（ゼウスの先）** — 新 CPU レベル2つ（読み深さ 7 / 8）＋
  「新しい扉が開く」演出、5個ずつ2段。命名案 A（全ギリシャ）/ B（全東洋）/
  折衷 を検討中。アイコン `icon/31.png`〜`icon/40.png` が10枚必要。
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
