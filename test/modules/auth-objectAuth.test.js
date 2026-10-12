// modules/auth/objectAuth.js のテスト.
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");

// テスト用グローバルのモック
let mockResponseObj = null;
let mockSessionUser = null;
let mockAdminUserIds = new Set();

global.$response = function () {
    if (!mockResponseObj) {
        let _status = 200;
        let _message = "OK";
        let _headers = {};
        let _body = null;
        let _redirectUrl = null;
        let _redirectStatus = null;

        mockResponseObj = {
            status: function (code, msg) {
                _status = code;
                _message = msg || "";
                return mockResponseObj;
            },
            header: function (k, v) {
                _headers[k.toLowerCase()] = v;
                return mockResponseObj;
            },
            body: function (b) {
                _body = b;
                return mockResponseObj;
            },
            redirect: function (url, params, status) {
                _redirectUrl = url;
                _redirectStatus = status || 302;
                return mockResponseObj;
            },
            _$get: function () {
                return {
                    status: _status,
                    message: _message,
                    headers: _headers,
                    body: _body,
                    redirectUrl: _redirectUrl,
                    redirectStatus: _redirectStatus
                };
            }
        };
    }
    return mockResponseObj;
};

global.$loadLib = function (name) {
    if (name === "session.js") {
        return {
            getCookie: async function () {
                return mockSessionUser;
            }
        };
    }
    if (name === "admin.js") {
        return {
            isAdmin: async function (userId) {
                return mockAdminUserIds.has(userId);
            }
        };
    }
    return require("../../modules/auth/" + name);
};

const objectAuth = require("../../modules/auth/objectAuth.js");
const rbac = require("../../modules/auth/rbac.js");

beforeEach(() => {
    mockResponseObj = null;
    mockSessionUser = null;
    mockAdminUserIds = new Set();
});

test("objectAuth.checkOwnership: 基本的な所有権の一致/不一致判定", async () => {
    const userA = { userId: "user-100" };
    const userB = { userId: "user-200" };
    const orderA = { id: "order-1", userId: "user-100", item: "Laptop" };

    // 所有者本人はアクセス可
    assert.equal(await objectAuth.checkOwnership(userA, orderA), true);
    // 他人はアクセス不可 (BOLA/IDOR防御)
    assert.equal(await objectAuth.checkOwnership(userB, orderA), false);

    // ユーザーIDが文字列/数値で直接渡された場合
    assert.equal(await objectAuth.checkOwnership("user-100", orderA), true);
    assert.equal(await objectAuth.checkOwnership("user-200", orderA), false);
    assert.equal(await objectAuth.checkOwnership(100, { id: "item-1", userId: 100 }), true);
});

test("objectAuth.checkOwnership: ownerField / userField のカスタム指定", async () => {
    const user = { accountId: "acc-123", email: "test@example.com" };
    const doc = { id: "doc-1", authorId: "acc-123", content: "Secret" };

    assert.equal(await objectAuth.checkOwnership(user, doc, {
        ownerField: "authorId",
        userField: "accountId"
    }), true);

    const docOther = { id: "doc-2", authorId: "acc-999" };
    assert.equal(await objectAuth.checkOwnership(user, docOther, {
        ownerField: "authorId",
        userField: "accountId"
    }), false);
});

test("objectAuth.checkOwnership: マルチテナント境界のチェック", async () => {
    const userOrgA = { userId: "user-1", tenantId: "org-A" };
    const userOrgB = { userId: "user-1", tenantId: "org-B" }; // IDが同じでも組織が異なる

    const dataOrgA = { id: "res-1", userId: "user-1", tenantId: "org-A" };

    assert.equal(await objectAuth.checkOwnership(userOrgA, dataOrgA, { tenantField: "tenantId" }), true);
    assert.equal(await objectAuth.checkOwnership(userOrgB, dataOrgA, { tenantField: "tenantId" }), false);
});

test("objectAuth.checkOwnership: 管理者バイパス (adminロール / admin.js)", async () => {
    const regularUser = { userId: "user-normal", role: "viewer" };
    const adminUser = { userId: "user-admin", role: "admin" };
    const res = { id: "item-1", userId: "user-other" };

    // 一般ユーザーは他人のリソースにアクセス不可
    assert.equal(await objectAuth.checkOwnership(regularUser, res), false);

    // adminロールを持つユーザーはバイパス可能 (デフォルト allowAdmin: true)
    assert.equal(await objectAuth.checkOwnership(adminUser, res), true);

    // allowAdmin: false の場合は管理者でも所有者でなければ拒否
    assert.equal(await objectAuth.checkOwnership(adminUser, res, { allowAdmin: false }), false);

    // admin.js の S3/初期管理者連携
    mockAdminUserIds.add("super@example.com");
    const superAdminUser = { userId: "super@example.com", role: "viewer" };
    assert.equal(await objectAuth.checkOwnership(superAdminUser, res), true);
});

test("objectAuth.checkOwnership: カスタムポリシー関数 (ABAC)", async () => {
    const user = { userId: "u-1", department: "sales" };
    const target = { id: "rep-1", dept: "sales", isConfidential: false };
    const confidentialTarget = { id: "rep-2", dept: "sales", isConfidential: true };

    const policy = (u, r) => u.department === r.dept && !r.isConfidential;

    assert.equal(await objectAuth.checkOwnership(user, target, { policy }), true);
    assert.equal(await objectAuth.checkOwnership(user, confidentialTarget, { policy }), false);
});

test("objectAuth.requireOwnership: ガード機能 (200 OK / 403 Forbidden / 404 Not Found)", async () => {
    mockSessionUser = { userId: "user-1" };
    const myResource = { id: "10", userId: "user-1" };
    const othersResource = { id: "11", userId: "user-2" };

    // 1. 本人リソース -> true
    const ok = await objectAuth.requireOwnership(myResource);
    assert.equal(ok, true);

    // 2. 他人リソース -> 403 Forbidden
    const forbidden = await objectAuth.requireOwnership(othersResource);
    assert.equal(forbidden, false);
    const resData403 = $response()._$get();
    assert.equal(resData403.status, 403);
    assert.equal(resData403.message, "Forbidden");

    // 3. 存在隠蔽オプション (notFoundOnDenied: true) -> 404 Not Found
    mockResponseObj = null;
    const notFound = await objectAuth.requireOwnership(othersResource, { notFoundOnDenied: true });
    assert.equal(notFound, false);
    const resData404 = $response()._$get();
    assert.equal(resData404.status, 404);
    assert.equal(resData404.message, "Not Found");

    // 4. throwError: true 時の例外送出
    await assert.rejects(async () => {
        await objectAuth.requireOwnership(othersResource, { throwError: true });
    }, (err) => err.status === 403);

    // 5. 未ログイン時は 401 Unauthorized
    mockSessionUser = null;
    mockResponseObj = null;
    const unauthorized = await objectAuth.requireOwnership(myResource);
    assert.equal(unauthorized, false);
    const resData401 = $response()._$get();
    assert.equal(resData401.status, 401);
});

test("objectAuth.scopeFilter: クエリ用フィルタへの境界スコープ安全注入", async () => {
    const user = { userId: "user-123", tenantId: "tenant-ABC" };

    // 1. 所有者IDの自動注入
    const filter1 = await objectAuth.scopeFilter({ status: "active" }, { user });
    assert.deepEqual(filter1, { status: "active", userId: "user-123" });

    // 2. テナントIDの同時注入
    const filter2 = await objectAuth.scopeFilter({ status: "active" }, {
        user,
        tenantField: "tenantId"
    });
    assert.deepEqual(filter2, {
        status: "active",
        userId: "user-123",
        tenantId: "tenant-ABC"
    });

    // 3. 管理者バイパス (allowAdminBypass: true)
    const adminUser = { userId: "admin-1", role: "admin" };
    const adminFilter = await objectAuth.scopeFilter({ status: "active" }, {
        user: adminUser,
        allowAdminBypass: true
    });
    assert.deepEqual(adminFilter, { status: "active" }); // userId が付加されない
});

test("rbac 統合: rbac 経由での checkOwnership / requireOwnership 呼び出し", async () => {
    mockSessionUser = { userId: "user-100" };
    const myItem = { id: 1, userId: "user-100" };
    const otherItem = { id: 2, userId: "user-999" };

    assert.equal(await rbac.checkOwnership(mockSessionUser, myItem), true);
    assert.equal(await rbac.checkOwnership(mockSessionUser, otherItem), false);

    assert.equal(await rbac.requireOwnership(myItem), true);
    assert.equal(await rbac.requireOwnership(otherItem), false);
    assert.equal($response()._$get().status, 403);
});
