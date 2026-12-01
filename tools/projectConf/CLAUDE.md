# ${PROJECT_NAME} プロジェクト固有の情報

このファイルは Claude Code や agy (Google Antigravity) がセッション開始時に自動的に読み込みます。ここにはプロジェクト固有の事実および minto フレームワークの利用ルールを記載します。

# プロジェクト概要

このプロジェクトは [minto](https://github.com/maachang/minto)（LLRT を使った AWS Lambda 軽量高速化フレームワーク）を使って構築されたサーバーレス Web アプリケーション / API（AWS Lambda 関数 URL または API Gateway 連携）です。

（このプロジェクト「${PROJECT_NAME}」が何をするものか、ここに記載する）

# 作業領域（.claudeWork）

- プロジェクト直下の `.claudeWork/` は AI 専用の作業領域（Git には一切コミットしない、`.gitignore` 済み）。
- セッション再起動時の引き継ぎ用メモや、調査結果・設計方針のドラフト置き場として利用する。
- プロジェクト固有の永続的な仕様は本ファイル（`CLAUDE.md`）に記載する。

# コーディング規約 & AI 開発ルール

- **独断での仕様決定禁止**: 実装を任された際、詳細仕様（データフィルタリング手法、抽出ロジック、制限値、除外基準など）を独断で決定・補完することは禁止。必ずユーザーの承認を得ること。
- **車輪の再発明の禁止**: minto が標準提供しているモジュール（`s3table`, `auth`, `notification`, `sdk`, `validate` 等）やグローバルヘルパー（`$log`, `$notifyError`, `$request()`, `$response()`）を優先活用し、独自ライブラリを安易に自作しない。
- **暗号・セキュリティ乱数の利用ルール（crypto.random 系の義務付け）**: `createRandom()` や `rand` は Xor128 による高速な疑似乱数生成器（PRNG）であり、暗号論的に安全ではありません。セッションID、トークン、パスワード、ソルト、暗号鍵などのセキュリティ・暗号化用途のランダム値として `Math.random()` や `createRandom` / `rand` 等の非暗号論的乱数を利用・想定することは厳禁。暗号・セキュリティ用途には必ず `crypto.randomBytes()` や `crypto.getRandomValues()`、`crypto.randomUUID()` などの標準 `crypto.random` 系暗号論的疑似乱数（CSPRNG）を使用すること。
- **npmなど外部ライブラリの利用禁止（ゼロ依存の維持）**: AWS Lambdaの制約（Layer登録上限が最大5つ等）や、LLRT実行環境においてNode.jsのnpmパッケージが正常に動作しない可能性（非互換リスク）があるため、minto ではnpm等の外部パッケージやライブラリは基本的に利用・追加しない。AIは外部ライブラリ（npmパッケージ等）の導入を前提とした実装を想定・提案してはならず、minto組み込みの機能・標準モジュール（`$loadLib`）、LLRT/Node.js標準組み込みAPI（WebCrypto、fetch等）で実装すること（ローカル検証用のAWS SDK等、フレームワークがあらかじめ定めている最小限の依存を除く）。
- **既存コメントの維持**: 処理内容が変わって意味が通じなくなる場合を除き、既存コメントを削除しない。
- **言語ルール**: コメントおよびユーザーへの返答・要約・説明文は常に**日本語**で記述する。
- **バグ修正フロー**: バグやエラーの原因調査を依頼された場合、即座に修正せず、まず原因と修正方針を報告して承認を得てから修正に着手する。
- **リファクタリング・共通化・全対応における網羅性の徹底（中途半端な対応・モグラ叩きの禁止）**:
  「全体を統一」「他にはあるか」「全部対応して」等の指示を受けた際、指摘された特定箇所や特定ファイルのみを局所的に修正して完了とみなすことは厳禁。必ず以下のフローを遵守すること:
  1. **着手時の全体検索**: 作業前に必ずプロジェクト全体（`public/`, `lib/`, `validates/` 等）に対して `grep` 検索等を実施し、対象ファイル・行・件数を網羅的に洗い出し、リスト化してから作業に着手する。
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
- **LLRT 互換性の維持**: Lambda 実行環境である LLRT の制約に従うこと（`for-await-of` 構文を避け `transformToString()` 等を使用、未サポート Node.js API を使わない）。

# minto フレームワーク原則 & アーキテクチャ

本プロジェクトは minto 環境（`${MINTO_HOME}`）上で動作します。

- **`${MINTO_HOME}/lambda/src/index.js`**: Lambda 関数 URL のリクエストハンドラ本体（デプロイ時は `mtpk` により `index.cjs` に変換）。
- **`${MINTO_HOME}/modules/`**: 共通モジュール群。`$loadLib("モジュール名.js")` でフラットにロード可能。
  - **自動フォールバック**: ローカル実行時は `${MINTO_HOME}/modules/` 配下を自動検索するため、プロジェクトの `lib/` 配下にファイルを**コピーしてはならない**。
  - **デプロイ時注意**: `mtpk` でデプロイ zip を作成する際、必要なモジュールカテゴリ（例: `-t s3table -t auth`）または `-t all` を明示的に指定する必要がある（`checkModules` コマンドで事前検査可能）。
- **`${MINTO_HOME}/public/`**: minto が提供する既製画面・静的アセット（例: `public/auth/mfa/` の MFA 画面一式など）。
  - プロジェクトの `public/` に同名ファイルがない場合、自動的に `${MINTO_HOME}/public/` 側へフォールバックされるため、コピーやラッパー作成は不要。
- **`${MINTO_HOME}/bin/`**: minto コマンド群（PATH 登録済み）。
- **`${MINTO_HOME}/docs/`**: フレームワークのドキュメント（`howto.md`, `s3MasterTable.md`, `s3-row-store-design.md`, `localAws.md`, `lambda.md` 等）。

---

# グローバルオブジェクト & 組み込みヘルパー

minto の `*.mt.js` / `*.mt.html` (JHTML) 内では以下のヘルパーが事前定義なしで利用できます。

| ヘルパー | 説明 | 主なメソッド / プロパティ |
|---|---|---|
| `$request()` | リクエスト情報の取得 | `.query(key)`, `.param(key)`, `.params()`, `.path()`, `.method()`, `.headers()`, `.header(key)`, `.body()`, `.json()`, `.ip()`, `.cookie(key)` |
| `$response()` | レスポンスの生成・返却 | `.json(data, status?)`, `.html(html, status?)`, `.redirect(url, status?)`, `.cookie(name, val, opt?)`, `.header(key, val)`, `.status(code)`, `.securityHeaders(headers)`, `.stream(async fn)` (SSE/Streaming対応) |
| `$log` | 構造化 JSON ログ出力 | `$log.info(...)`, `$log.warn(...)`, `$log.error(...)`, `$log.debug(...)`<br>※ `$requestId()`, `path`, `method` が自動付与される。 |
| `$notifyError(err, context?, opt?)` | Slack への一元化エラー通知 | Webhook URL (`SLACK_WEBHOOK_URL`) または Slack Bot Token を自動判別してスタックトレース付きリッチ通知を送信 |
| `$loadLib("name.js")` | モジュールのロード | `lib/` → `${MINTO_HOME}/modules/` の順で検索してロード |
| `$loadConf("conf名")` | 設定 JSON の取得 | `conf/{conf名}.json` を取得（`.local.json` / `.test.json` があれば自動優先） |
| `$view(path, data)` | JHTML の描画 | `public/` 配下の JHTML テンプレートをサーバーサイドレンダリング |
| `$requestId()` | リクエスト ID | Snowflake / Lambda リクエスト一意 ID |
| `$require(mod)` | Node 標準ライブラリ require | `crypto`, `path`, `fs` 等の安全な呼び出し |

---

# 主要モジュール クイックリファレンス (`$loadLib`)

### 1. `s3table`（S3 データストア & ページネーション）
- **`s3MasterTable.js`**: テーブル全体を 1 つの JSON として S3 に保存。**書き込み少・読み込み多**向け（全件キャッシュ・インメモリ高速検索）。
- **`s3IndexTable.js`**: 1 行 = 1 ファイルで S3 保存。**書き込み頻度高**向け（物理インデックスによる $O(1)$ 検索、書き込み競合なし）。
- **`paginate.js`**:
  - `paginate.query(db, tableName, options)`: S3 `StartAfter` 直結の高速カーソル式（$O(1)$）およびオフセット式ページネーション。
  - `paginate.url(url, cursorOrPage, paramName)`: SSR / リンク生成用ヘルパー。
- **`s3presign.js`**: AWS SigV4 署名付き URL 生成（Direct to S3 アップロード `createPresignedPutUrl` / 一時ダウンロード `createPresignedGetUrl`）。
- **`s3Lock.js`**: S3 `IfNoneMatch` による分散排他ロック。
- **`seqId.js`**: Snowflake ID（固定長 16 桁 hex）採番。

### 2. `auth`（認証・認可 & セキュリティ）
- **`session.js`**: S3 ベースセッション管理（Cookie 自動連携、1 実行毎キャッシュ内蔵、セッション固定化攻撃対策 `regenerateCookie()` 提供）。設定は `conf/session.json`（`bucket`, `prefix`, `timeoutMin`, `samesite`, `secure`, `region`）で管理。本番環境でのセキュアクッキー（`secure: true`）やSameSite（`lax`/`strict`/`none`）属性に対応。
- **`csrf.js`**: CSRF トークン生成・検証。HMAC 署名シークレットは環境変数 `CSRF_SECRET` で管理（本番運用では必ず設定）。
- **`rbac.js`**: ロールベース認可（`hasRole`, `hasPermission`, `routeGuard`、ロール階層継承、`checkOwnership` / `requireOwnership` 統合）。
- **`objectAuth.js`**: オブジェクトレベル認可（BOLA / IDOR 防止ガード `requireOwnership(resource, options)`、所有権検証 `checkOwnership`、存在隠蔽404対応、マルチテナント境界チェック、全件漏洩防止用クエリスコープ注入 `scopeFilter`）。
- **`lockout.js`**: アカウントロック & IP Auto-ban（クレデンシャルスタッフィングおよびブルートフォース保護。連続失敗制限 `recordFailure`、ロック判定 `check`、段階的バックオフ `exponential: true`）。
- **`apiKey.js`**: APIキー / Bearerトークン認証ガード（定数時間比較、`apiKey.guard()`）。
- **`webhookSig.js`**: Webhook HMAC署名検証ガード（GitHub/Stripe/Slack対応、`webhookSig.guard()`）。
- **`rateLimit.js`**: 固定費0円の軽量インメモリレートリミット（429ガード、`rateLimit.guard()`）。
- **`password.js`**: パスワードハッシュ化（SHA-256 + salt）。
- **`jwt.js`**: JWT 署名・検証（HS256強制、`alg: none` 攻撃遮断、`nbf` 検証、`revoke`/`isRevoked` によるブラックリスト失効管理）。
- **`cors.js`**: CORS プリフライト / レスポンスヘッダー組み立て。

### 3. `notification`（ログ & 通知）
- **`log.js`**: 構造化 JSON ログ出力。
- **`notifyError.js`**: Slack エラー通知。
- **`sendSlack.js`**: Slack メッセージ送信（Incoming Webhook & Bot Token `chat.postMessage`）。
- **`sendGithub.js`**: GitHub Issue 自動起票。

### 4. `validate` & `util` & `csv` & `sdk`
- **`modules/util/`**:
  - `dateEx.js`: Date 拡張（時差防止パース、チェーン加減算 `change`・リセット `clear`、フォーマット出力 `toFormatString`/`toString`、期間判定 `between`/`isBetween`）。
  - `encrypt.js`: WebCrypto AES-256-GCM 可逆暗号化（`encrypt`/`decrypt`）、ランダムトークン（`randomToken`）、ハッシュ（`sha256`/`hmac`）、タイミング攻撃防止（`timingSafeEqual`）。
  - `format.js`: 金額/カンマ（`money`/`comma`）・逆変換（`unmoney`/`uncomma`）、全角半角（`toHalfWidth`/`toFullWidth`）、かな（`toHiragana`/`toKatakana`）、バイト表記（`bytes`）、マスク（`mask`）、切り詰め（`truncate`）、HTMLエスケープ（`escapeHtml`）。
  - `http.js`: タイムアウト・自動リトライ・クエリ結合付き軽量 HTTP クライアント（`get`/`getJson`/`post`/`postJson`/`put`/`delete`）。SSRF防御オプション（`ssrfProtection: true`、`validateUrlForSsrf`、`isPrivateIp`）によりプライベートIP・クラウドメタデータへの不正通信を遮断。
- **`validate.js`**: オブジェクトのスキーマ検証。`validate.check(data, schema)` で検証を実施（サポート型: `string`, `int`, `float`, `boolean`, `date` / ルール: `required`, `default`, `minLen`/`maxLen`, `min`/`max`, `range`, `mail`, `url`, `zip`, `tel`, `date`, `time`, `alphaNum`, `pattern`, `enum`, `custom`, `messages`）。
  - **AIバリデーション定義 (`validates/`)**: AIで定義・生成したバリデーションスキーマ（JSモジュール）は `validates/{name}.js` に配置し、エンドポイントから `$loadLib("validates/{name}.js")` で読み込んで `validate.check()` で利用する。
    ```js
    // validates/userRegister.js
    module.exports = {
        userId: { type: "string", required: true, minLen: 3, maxLen: 32, alphaNum: true },
        email:  { type: "string", required: true, mail: true }
    };
    // public/api/register.mt.js 内での利用例:
    // const validate = $loadLib("validate.js");
    // const schema = $loadLib("validates/userRegister.js");
    // const result = validate.check($request().params(), schema);
    ```
- **`csv.js` / `memoryTable.js`**: CSV パース・エクスポート、インメモリソート・集計。
- **`sdk/*.js`**: AWS SDK v3 ラッパー（`sqsSdk`, `dynamoDbSdk`, `sesSdk`, `kmsSdk`, `secretsManagerSdk`, `parameterStoreSdk`, `snsSdk`）。

### 5. `jhtml.browser.js`（フロントエンド・ブラウザ用 JHTML ランタイム）
- **役割**: ブラウザ側での動的 DOM 構築、テンプレートレンダリング、軽量 API クライアント、フォーム操作、イベント委任、状態管理。外部依存ゼロ（Pure JS）。
- **読み込み**: `<script src="/js/jhtml.browser.js"></script>`（フレームワーク本体から自動フォールバック配信）。
- **主な機能**: `jhtml.html`...``, `jhtml.raw()`, `jhtml.render()`, `jhtml.renderTo()`, `jhtml.$()` / `jhtml.$$()`, `jhtml.refs()`, `jhtml.on()`, `jhtml.api` (`get`/`post`/`put`/`del`), `jhtml.form()` / `jhtml.form.fill()`, `jhtml.show()` / `jhtml.hide()` / `jhtml.toggle()`, `jhtml.state()`, `jhtml.format`, `jhtml.poll()`, `jhtml.toast`, `jhtml.alert`, `jhtml.storage`。

---

# ローカル実行・デプロイ手順

`${MINTO_HOME}/bin` に PATH が通っているため、以下のコマンドがそのまま実行できます。

- `npm install`: `@aws-sdk/client-s3` のローカルインストール。
- `minto`: ローカル開発サーバー起動（デフォルト `http://127.0.0.1:3210/`）。
  - **ホットリロード / ライブリロード内蔵**: `public/`, `lib/`, `conf/` の変更はサーバー再起動不要で即座に反映される。
- `localAws [-p 9911] [-d .localS3]`: ローカル S3 + SQS エミュレータ。
- `tableTool -t <master|index> -c <createTable|alterTable|alterIndex|dropTable|backupTable|restoreTable|listBackups|previewRestore|pruneBackups|restoreBackupAs|describeBackup|exportCsv|importCsv|dump|import>`: S3 テーブル定義・データ管理（マイグレーション、世代バックアップ/リストア、ローカルJSONL/CSV dump/import）。
- `checkModules`: デプロイ前の `$loadLib` 依存関係・`-t` オプション漏れチェック。
- `mtpk [-t {カテゴリ名} ...] [-t all]`: AWS Lambda デプロイ用 zip (`mtpack.zip`) の作成。

---

# ディレクトリ構成

| ディレクトリ・ファイル | 役割 |
|---|---|
| `public/` | Web コンテンツ・動的スクリプト (`*.mt.js` / `*.mt.html`) の配置先 |
| `lib/` | プロジェクト固有の `$loadLib()` モジュールの配置先 |
| `validates/` | AI定義またはプロジェクト固有のバリデーションスキーマ定義 (`*.js`) の配置先 |
| `conf/` | 設定 JSON (`minto.json`, `table/*.json`, `security.json`, `session.json`, `notify.json` 等) の配置先。<br>`*.local.json` はローカル実行時優先、`*.test.json` はテスト時優先（デプロイ zip からは自動除外）。 |
| `package.json` | ローカル開発用依存関係 |
| `.claude/CLAUDE.md` | 本ファイル |

# あえてやってないこと

- **SMS（ショートメッセージ）認証・通知の不採用**:
  - SMS送信サービス（AWS SNS SMSやTwilio等）は従量課金単価が非常に高く（国内宛1通約8円〜15円、国外宛さらに高額）、月額固定費やスパム送信・SMSポンプ攻撃による高額請求リスクを招くため、mintoの基本方針（「固定費ほぼ0円・安全・低リスク」）に反する。また送達元番号（Sender ID）の申請や携帯キャリアの審査・規制対応など導入・運用ハードルが極めて高いため、認証・通知用途にはSMSは基本利用しない（代わりにメール/SESやTOTPアプリ、Google認証/GAS SSO等を利用する）。

# 未対応・残課題(随時更新)

プロジェクト固有の未対応・課題、およびフレームワーク全体のバックログ（詳細は `docs/memo/todo-list.md` を参照）:
- `conf/security.json` への `rateLimit` 設定統合（自動レートリミットガード）
- 環境診断 & トラブルシュートツール (`bin/doctor`)
- 大容量CSVのストリーミング / チャンク処理
- Magic Link / メールワンタイムパスコード (OTP) 認証
- プロジェクト / CRUD 画面雛形ジェネレーター (`minto create` / `minto gen`)
- ローカルSESエミュレータ（擬似メールボックス）

