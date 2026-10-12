///////////////////////////////////////////////
// オブジェクトレベル認可 (BOLA/IDOR対策) ヘルパー.
//
// BOLA (Broken Object Level Authorization: 不適切なオブジェクトレベル認可)
// および IDOR (Insecure Direct Object References: 不適切な直接オブジェクト参照)
// を防止するためのオブジェクト所有権・所属テナント・カスタムポリシー検証モジュール.
//
// 認証済みユーザーが他人のデータ (注文情報, プロフィール, 請求書, アップロードファイル等)
// のIDを指定して不正に閲覧・更新・削除する脅威を遮断する.
///////////////////////////////////////////////
(function () {
    'use strict';

    // セッションモジュール(遅延ロード).
    let _session = null;
    const _getSession = function () {
        if (_session == null) {
            try {
                _session = $loadLib("session.js");
            } catch (e) {
                _session = null;
            }
        }
        return _session;
    };

    // adminモジュール(遅延ロード).
    let _admin = null;
    const _getAdmin = function () {
        if (_admin == null) {
            try {
                _admin = $loadLib("admin.js");
            } catch (e) {
                _admin = null;
            }
        }
        return _admin;
    };

    // rbacモジュール(遅延ロード).
    let _rbac = null;
    const _getRbac = function () {
        if (_rbac == null) {
            try {
                _rbac = $loadLib("rbac.js");
            } catch (e) {
                _rbac = null;
            }
        }
        return _rbac;
    };

    // ユーザー識別子の候補プロパティ名
    const _DEFAULT_USER_KEYS = ["userId", "id", "user", "mail", "email"];

    // 所有者識別子の候補プロパティ名
    const _DEFAULT_OWNER_KEYS = ["userId", "ownerId", "accountId", "createdBy", "authorId", "user"];

    // テナント識別子の候補プロパティ名
    const _DEFAULT_TENANT_KEYS = ["tenantId", "orgId", "companyId", "workspaceId", "groupId"];

    // オブジェクトから指定された候補キーのいずれかの値を取り出す
    const _extractValue = function (obj, candidateKeys) {
        if (!obj || typeof obj !== "object") return null;
        if (typeof candidateKeys === "string") {
            return obj[candidateKeys] !== undefined ? obj[candidateKeys] : null;
        }
        if (Array.isArray(candidateKeys)) {
            for (let i = 0; i < candidateKeys.length; i++) {
                const k = candidateKeys[i];
                if (obj[k] !== undefined && obj[k] !== null) {
                    return obj[k];
                }
            }
        }
        return null;
    };

    // 現在のセッションからログインユーザーを取得
    const getUser = async function () {
        const sess = _getSession();
        if (!sess) return null;
        try {
            const sessionData = await sess.getCookie();
            if (!sessionData) return null;
            return sessionData;
        } catch (e) {
            return null;
        }
    };

    // ユーザーが管理者であるかを判定 (adminロールまたはadmin.js)
    const isAdminUser = async function (user) {
        if (!user) return false;
        // 1. admin.js 判定
        const adm = _getAdmin();
        if (adm && typeof adm.isAdmin === "function") {
            try {
                const uid = _extractValue(user, _DEFAULT_USER_KEYS);
                if (uid && await adm.isAdmin(uid)) {
                    return true;
                }
            } catch (e) {
                // ignore
            }
        }
        // 2. rbac ロール判定
        const rbac = _getRbac();
        if (rbac && typeof rbac.hasRole === "function") {
            try {
                if (rbac.hasRole(user, "admin")) {
                    return true;
                }
            } catch (e) {
                // ignore
            }
        } else if (user.role === "admin" || (Array.isArray(user.roles) && user.roles.includes("admin"))) {
            return true;
        }
        return false;
    };

    // ユーザーがリソースの所有者（またはアクセス許可者）であるかチェック(boolean)
    // user: ユーザーオブジェクト または ユーザーID文字列
    // resource: 対象のリソースオブジェクト
    // options: {
    //   ownerField: 所有者フィールド名または配列 (デフォルト: ["userId", "ownerId", "accountId", "createdBy", "authorId", "user"])
    //   userField: ユーザー識別子フィールド名または配列 (デフォルト: ["userId", "id", "user", "mail", "email"])
    //   tenantField: テナントフィールド名または配列 (設定時、組織・テナント一致を検証)
    //   tenantUserField: ユーザー側テナントフィールド名または配列 (デフォルトは tenantField と同じ)
    //   allowAdmin: 管理者をバイパス許可するか (デフォルト: true)
    //   policy: カスタム認可関数 (user, resource) => boolean
    // }
    const checkOwnership = async function (user, resource, options) {
        options = options || {};
        if (!user || !resource) return false;

        // 1. 管理者バイパスチェック (allowAdmin: true がデフォルト)
        if (options.allowAdmin !== false) {
            const isAdmin = await isAdminUser(user);
            if (isAdmin) {
                return true;
            }
        }

        // 2. カスタムポリシー関数が存在する場合の判定
        if (typeof options.policy === "function") {
            try {
                const policyResult = await options.policy(user, resource);
                if (!policyResult) return false;
                // policy が明示的に指定された場合、追加のキー比較オプションがなければ policy の結果を尊重
                if (!options.ownerField && !options.tenantField) {
                    return true;
                }
            } catch (e) {
                return false;
            }
        }

        // 3. テナント (マルチテナント境界) チェック
        if (options.tenantField) {
            const tenantKeys = options.tenantField;
            const userTenantKeys = options.tenantUserField || tenantKeys;
            const resTenant = _extractValue(resource, tenantKeys);
            const userTenant = _extractValue(user, userTenantKeys);

            if (resTenant == null || userTenant == null || String(resTenant) !== String(userTenant)) {
                return false;
            }
        }

        // 4. 所有者 (ユーザー単位境界) チェック
        const ownerKeys = options.ownerField || _DEFAULT_OWNER_KEYS;
        const resOwner = _extractValue(resource, ownerKeys);

        // ユーザーが文字列/数値の場合は直接比較
        if (typeof user === "string" || typeof user === "number") {
            if (resOwner != null && String(resOwner) === String(user)) {
                return true;
            }
            return false;
        }

        const userKeys = options.userField || _DEFAULT_USER_KEYS;
        const currentUserId = _extractValue(user, userKeys);

        if (resOwner != null && currentUserId != null && String(resOwner) === String(currentUserId)) {
            return true;
        }

        return false;
    };

    // 拒否時のレスポンスまたはエラー送出処理
    const _handleDenied = function (isNotLoggedIn, options) {
        options = options || {};

        // 存在隠蔽のための 404 (Not Found) 設定
        // 攻撃者にIDが存在するかどうかを特定させないためのセキュリティ対策
        const notFound = options.notFoundOnDenied === true;
        const status = isNotLoggedIn ? 401 : (notFound ? 404 : 403);
        const message = isNotLoggedIn ? "Unauthorized" : (notFound ? "Not Found" : "Forbidden");

        if (options.throwError === true) {
            if (typeof HttpError === "function") {
                throw new HttpError({ status: status, message: message });
            }
            const err = new Error(message);
            err.status = status;
            throw err;
        }

        if (typeof $response === "function") {
            const res = $response();
            if (isNotLoggedIn) {
                if (options.loginUrl) {
                    res.redirect(options.loginUrl, null, 302);
                    return false;
                }
                res.status(401, "Unauthorized");
                res.body({ error: "Unauthorized", message: "Login required" });
            } else {
                if (notFound) {
                    res.status(404, "Not Found");
                    res.body({ error: "Not Found", message: "Resource not found" });
                } else {
                    if (options.forbiddenUrl) {
                        res.redirect(options.forbiddenUrl, null, 302);
                        return false;
                    }
                    res.status(403, "Forbidden");
                    res.body({ error: "Forbidden", message: "Access denied to target resource" });
                }
            }
        }
        return false;
    };

    // リソースに対する所有権を要求するガード (ハンドラー内用)
    // 成功時: true
    // 失敗時: false (401/403/404レスポンス設定) または 例外throw
    const requireOwnership = async function (resource, options) {
        options = options || {};
        let user = options.user;
        if (!user) {
            user = await getUser();
        }

        if (!user) {
            return _handleDenied(true, options);
        }

        if (!resource) {
            // リソース自体が null/undefined の場合
            return _handleDenied(false, Object.assign({}, options, { notFoundOnDenied: true }));
        }

        const ok = await checkOwnership(user, resource, options);
        if (!ok) {
            return _handleDenied(false, options);
        }
        return true;
    };

    // クエリやS3Tableフィルタに所有者・テナント境界スコープを安全に注入するヘルパー
    // baseFilter: 元のフィルタオブジェクト (省略可)
    // options: {
    //   ownerField: 所有者フィールド名 (デフォルト: "userId")
    //   tenantField: テナントフィールド名 (指定時テナントIDも注入)
    //   user: ユーザーオブジェクト (省略時は現在のセッション)
    //   allowAdminBypass: 管理者の場合にスコープ注入を省略するか (デフォルト: false)
    // }
    const scopeFilter = async function (baseFilter, options) {
        options = options || {};
        let user = options.user;
        if (!user) {
            user = await getUser();
        }

        const filter = Object.assign({}, baseFilter);
        if (!user) {
            return filter;
        }

        if (options.allowAdminBypass === true) {
            const isAdmin = await isAdminUser(user);
            if (isAdmin) {
                return filter;
            }
        }

        const ownerKey = options.ownerField || "userId";
        const userKeys = options.userField || _DEFAULT_USER_KEYS;
        const currentUserId = _extractValue(user, userKeys);
        if (currentUserId != null) {
            filter[ownerKey] = currentUserId;
        }

        if (options.tenantField) {
            const tenantKey = options.tenantField;
            const userTenantKeys = options.tenantUserField || _DEFAULT_TENANT_KEYS;
            const currentTenantId = _extractValue(user, userTenantKeys);
            if (currentTenantId != null) {
                filter[tenantKey] = currentTenantId;
            }
        }

        return filter;
    };

    exports.getUser = getUser;
    exports.isAdminUser = isAdminUser;
    exports.checkOwnership = checkOwnership;
    exports.requireOwnership = requireOwnership;
    exports.scopeFilter = scopeFilter;
})();
