# minto（llrtを使ったAWS Lambda URL Function コールドスタート軽量化）プロジェクト固有の情報

このファイルはClaude Codeがセッション開始時に自動的に読み込みます。 ここにはプロジェクト固有の事実を書く。 汎用的な開発知識（言語仕様・設計原則の教科書的説明など）は書かない。

# プロジェクト概要
minto（llrtを使ったAWS Lambda軽量化） は、軽量化モジュール llrt を使って AWS Lambdaでの URL Function 実行時のコールドスタート高速化 を目的とした軽量Webアプリフレームワークである.

# 作業領域（.claudeWork）

- プロジェクト直下の `.claudeWork/` はClaude Code専用の作業領域（Gitには一切コミットしない、.gitignore済み）
- セッションが落ちて再起動すると直前の会話内容は失われるため、途中の提案・調査結果・未確定の方針などで残しておきたいものは、このフォルダにファイルとして書いておくこと
- セッション開始時、作業に関連しそうであれば `.claudeWork/` の中身を確認すること
- プロジェクト固有の永続的な事実はここではなく本ファイル（CLAUDE.md）に書く。`.claudeWork`はあくまで一時的な作業メモ置き場

# コーディング規約

- 私の認識が常に正しいとは限らない。言っていることが本当に正しいか常に批判的に検証すること
- 実際の作業（コード生成など）に着手する前に、計画しているアプローチを報告すること
- 場当たり的、あるいは即興的で指示と関係ない狭い範囲を見ての対応を、許可無く行う事は絶対に禁止（必ず承認を得る）
- 実装を任された際「妥当」と思われる自身の判断に基づいて「詳細仕様」（データフィルタリング手法、抽出ロジック、初期値、制限値、除外基準など）を独断で決定・補完することは禁止
- 既存のコメントは、処理が変わって意味が通じなくなる場合以外は削除しない
- ただし、一時的なログ出力などの実装については、役割が終わった場合は削除する
- **npmなど外部ライブラリの利用禁止（ゼロ依存の維持）**: AWS Lambdaの制約（Layer登録上限が最大5つ等）や、LLRT実行環境においてNode.jsのnpmパッケージが正常に動作しない可能性（非互換リスク）があるため、minto ではnpm等の外部パッケージやライブラリは基本的に利用・追加しない。AIは外部ライブラリ（npmパッケージ等）の導入を前提とした実装を想定・提案してはならず、minto本体・モジュール、LLRT/Node.js標準組み込みAPI（WebCrypto、fetch等）で実装すること（ローカル検証用のAWS SDKやテスト用node:test等、フレームワークがあらかじめ定めている最小限の依存を除く）。
- **暗号・セキュリティ乱数の利用ルール（crypto.random 系の義務付け）**: `createRandom()` や `rand` は Xor128 による高速な疑似乱数生成器（PRNG）であり、暗号論的に安全ではない。セッションID、トークン、パスワード、ソルト、暗号鍵などのセキュリティ・暗号化用途のランダム値として `Math.random()` や `createRandom` / `rand` 等の非暗号論的乱数を利用・想定することは厳禁。暗号・セキュリティ用途には必ず `crypto.randomBytes()` や `crypto.getRandomValues()`、`crypto.randomUUID()` などの標準 `crypto.random` 系暗号論的疑似乱数（CSPRNG）を使用すること。
- コメントは日本語で書く
- ユーザーへの返答・要約・説明文は常に日本語で書く（英語での応答は禁止）
- バグ・エラーの原因調査を依頼された場合、原因が判明しても即座に修正しない。まず原因内容と修正方針を報告し、ユーザーの承認を得てから修正に着手すること（「原因確認」と「修正」は別の許可が必要な作業として扱う）
- **リファクタリング・共通化・全対応における網羅性の徹底（中途半端な対応・モグラ叩きの禁止）**:
  「全体を統一」「他にはあるか」「全部対応して」等の指示を受けた際、指摘された特定箇所や特定ファイルのみを局所的に修正して完了とみなすことは厳禁。必ず以下のフローを遵守すること:
  1. **着手時の全体検索**: 作業前に必ずプロジェクト全体（`lambda/src/`, `modules/`, `tools/`, `sample/` 等）に対して `grep` 検索等を実施し、対象ファイル・行・件数を網羅的に洗い出し、リスト化してから作業に着手する。
  2. **完了前の残存ゼロ検証**: 修正完了後、必ず再度全体検索コマンド（`git grep` 等）を実行し、対象の古いパターンや未対応箇所がプロジェクト内に残っていない（残存件数0、または意図的な除外のみ）ことを機械的に確認・検証する。
  3. **網羅性の報告**: 報告時にはどのファイルを対象にし、残存確認を実施して全件対応が完了したことを明確に示すこと。
- **フロントエンド DOM 操作・レイアウト変更 & 画面スクリプトにおける `jhtml.browser.js` の利用義務**:
  HTMLファイルや jhtml（`*.mt.html`）ファイルなどにおいて、ブラウザ JavaScript で**「レイアウトの変更を行う＝DOM操作」**（動的DOM生成・挿入、スタイル・表示切り替え、イベント登録、API通信、フォーム入出力、進捗ポーリング等）を実装・改修する際は、生の `document.getElementById` や生 `fetch`、インライン `onclick`、独自 `escapeHtml` などをベタ書きせず、必ず `<script src="/js/jhtml.browser.js"></script>` を読み込み、`jhtml.html`, `jhtml.$`, `jhtml.refs`, `jhtml.on`, `jhtml.api`, `jhtml.form`, `jhtml.show/hide`, `jhtml.poll` などの提供ユーティリティを利用すること。
- **BOLA/IDOR対策の義務付け（オブジェクトレベル認可の徹底）**:
  昨今API・Webアプリの情報漏えいで最大の原因となっている **BOLA (Broken Object Level Authorization) / IDOR (不適切な直接オブジェクト参照)** を防ぐため、ID指定でリソース（注文、ユーザー情報、ファイル、請求書など）を取得・更新・削除するエンドポイントでは、**「ログイン済みか」「ロールがあるか」だけでなく、必ず「リクエスト者が対象リソースの所有者またはアクセス権者か」の検証を義務付ける**。
  - リソース操作エンドポイントの実装時は、`$loadLib("objectAuth.js")`（または `rbac.js`）の `requireOwnership(resource, options)` や `checkOwnership(user, resource, options)` を必ず適用すること。
  - 他人のリソースへの不正アクセス検知時は、攻撃者にリソースIDの存在有無を推測させないため `notFoundOnDenied: true`（404 Not Found 返却）の利用を推奨する。
  - S3Tableや検索クエリで一覧・検索を行う際も、全件漏洩を防ぐため `objectAuth.scopeFilter(filter, { tenantField, ... })` を活用して安全に所有者・テナント境界を注入すること。
- **ブルートフォース・クレデンシャルスタッフィング対策（アカウントロック & レートリミット）**:
  ログイン、パスワードリセット、認証コード入力等のセキュリティ境界では、総当たり攻撃やリスト型攻撃（Credential Stuffing）を防ぐため、`$loadLib("lockout.js")` または `$loadLib("rateLimit.js")` を必ず適用すること。
  - 認証失敗時は `await lockout.recordFailure(username)` を呼び出し、連続失敗時にアカウントを自動ロック（一定時間 429 またはエラー返却）。
  - IP単位の大量試行やエンドポイントへの集中DoSには `rateLimit.guard()` または `lockout.check(ip, 'ip')` を適用して遮断すること。
- **外部リクエストにおけるSSRF（Server-Side Request Forgery）防御**:
  Webhook送信や外部API呼び出し、ユーザー指定URLの取得など外部HTTP通信を行う際は、AWSメタデータエンドポイント（`169.254.169.254`）やローカル/プライベートIP（`127.0.0.1`, `10.0.0.0/8`, `192.168.0.0/16` 等）への内部侵入・認証情報搾取を防ぐため、`$loadLib("http.js")` の `ssrfProtection: true` オプションまたは `validateUrlForSsrf(url)` を利用すること。
- **定数時間比較によるタイミング攻撃対策**:
  APIキー、HMAC署名、認証トークン、パスワード照合などの機密文字列の一致検証には、通常の `===` による文字列比較（文字単位で不一致時に早期リターンしタイミング推測を許す）を行わず、必ず `$loadLib("encrypt.js")` の `timingSafeEqual(a, b)` を使用すること。

# プロジェクトタイプ

- llrtと言う aws Lambda で実行可能な node.js 互換があるものを利用している.
  - https://github.com/awslabs/llrt
- llrt で実行されるもの（影響があるもの）は以下のディレクトリ以下となる
  - lambda/src
  - modules
  - sample
- minto をローカルで実行する環境は tools 以下にまとまっており、これは node.js か bun.js で利用する必要がある.

# ディレクトリ構成 

| ディレクトリ | 役割 |
|-------------|------|
| README.md | ドキュメントトップ(md) |
| .gitignore | githubリポジトリで利用するファイル(閲覧不要) |
| .claudeWork/ | Claude Code専用の作業領域（Gitにコミットしない）。詳細は作業領域（.claudeWork）節を参照 |
| bin | tools 関連のローカルで実行するためのコマンド機能.
| docs | minto のドキュメント |
| lambda/src/index.js | aws lambda で実行する index.js ファイル |
| modules | minto で AWS Lambda で実行時に利用可能（選択）なモジュール群 |
| sample | サンプルソースコード |
| tools | ローカル実行を行う場合、コマンド実行用の js プログラムが格納されている |
| test | lambda/src・modules・tools の動作確認用テスト（node:test使用）。詳細は docs/testing.md 参照 |
| package.json | `npm test`(= `node --test`)でテストを実行するためだけの最小構成ファイル。依存パッケージは定義していない |

# 設計原則

- コンポーネントの再利用性を高める: 同じ実装、似たような実装は、共通化を図る
- シンプル化を意識したコーディング: スパゲティコーディングをしない
- 各ソースコードに「AIメモ」を作成: 過去のミスや問題が起きてしまう事を繰り返さない対策を行う
  - AIメモは必要なソースコードに対して、先頭部分に記載されているので、そこに追加・新たに必要な場合は新規でセットする

# あえてやってないこと

# ローカル実行・テスト実行の仕組み（2026-07時点、詳細は docs/setup.md・docs/localAws.md・docs/testing.md 参照）

- `tools/localAws.js`（旧`localS3.js`）: ローカルAWSエミュレータ。S3(REST API)とSQS(AWS JSON 1.0 protocol)の両方を同一サーバー・同一ポートでエミュレートする（`bin/localAws`）
- `tools/localSqsPoller.js`: SQSトリガー→Lambda呼び出し（実AWSのイベントソースマッピングのポーリング挙動）をローカルで再現するツール（`bin/localSqsPoller`）。`public/runSqs.mt.js`のローカル動作確認に使う
- `conf/xxx.local.json`（ローカル実行専用）・`conf/xxx.test.json`（`MINTO_TEST_MODE=true`設定時のテスト実行専用）: 任意の`conf/xxx.json`に対する上書き。存在すればそちらが優先され、`mtpk`のデプロイzipには含まれない
  - この解決ロジック（`resolveLocalConf`/`isTestMode`）は`tools/lambdaOverrides.js`に集約されている
  - `lambda/src/index.js`自体の内部処理（`conf/table/*.json`・mime.json・etags.json読み込み含む）は、常に公開済みの`_g.$loadConf`経由で呼び出す作りになっており、`tools/webapps.js`（`minto`コマンド）・`tools/lambdaOverrides.js`（`tableTool`・`localSqsPoller`が使用）のどちらが上書きしても一貫して反映される
  - **AIメモ**: 以前`$loadConf`だけ内部でプライベートなローカル変数（`_$loadConf`）を直接呼んでおり、外部からの`global.$loadConf`上書きが`tableTool`経由の`conf/table/*.json`読み込みに反映されない不具合があった。修正済みだが、今後`lambda/src/index.js`に新しい`_g.$xxx`系の関数を追加する際は、内部利用箇所も必ず`_g.`経由（またはローカル変数を作らず直接`_g.$xxx = ...`で定義）にすること。ローカル変数化して内部だけそれを呼ぶと、この問題を再発させる

# 未対応・残課題(随時更新)

- 以下は方針合意済みだが未実装（詳細は `.claudeWork/progress.md` 参照）
  - セキュリティヘッダーの共通化（CSP等）
  - XSS対策（jhtml出力時のエスケープ処理などの整備）
  - Bearer token / APIキー認証
  - Webhook署名検証
- `modules/sdk/*`のうち`dynamoDb`・`kms`・`parameterStore`・`secretsManager`・`ses`・`sns`、`modules/notification/*`（sendSlack, sendGithub）はテスト未対応（外部AWS/API依存でモック困難なため意図的に対象外。詳細は `docs/testing.md` 参照）。`sqsSdk.js`は`tools/localAws.js`のSQSエミュレーション機能を使ってテスト済み
- `bin/initMinto`, `bin/mkmt` はCLIラッパー自体の直接テストなし
