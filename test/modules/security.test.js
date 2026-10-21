'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('../../modules/auth/jwt.js');
const encrypt = require('../../modules/util/encrypt.js');
const http = require('../../modules/util/http.js');
const lockout = require('../../modules/auth/lockout.js');

test('security: JWTアルゴリズム検証と署名なし(none攻撃)の遮断', async () => {
    const secret = 'super-secret-key-1234567890123456';
    const payload = { userId: 'alice', role: 'admin' };
    const validToken = jwt.sign(payload, secret, { expiresIn: 3600 });
    assert.ok(validToken);

    // 正常検証
    const verified = jwt.verify(validToken, secret);
    assert.equal(verified.userId, 'alice');

    // 1. "alg": "none" に細工されたヘッダーをシミュレート
    const maliciousHeader = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
    const parts = validToken.split('.');
    const noneToken = maliciousHeader + '.' + parts[1] + '.';

    // none トークンは検証失敗 (null)
    const noneRes = jwt.verify(noneToken, secret);
    assert.equal(noneRes, null);

    // noError: false 時は例外送出
    assert.throws(() => {
        jwt.verify(noneToken, secret, { noError: false });
    }, /Unsupported JWT algorithm/);
});

test('security: JWT not-before (nbf) 検証', async () => {
    const secret = 'secret-key';
    const futureSec = Math.floor(Date.now() / 1000) + 300; // 5分後
    const token = jwt.sign({ userId: 'bob', nbf: futureSec }, secret, { expiresIn: 3600 });

    const verified = jwt.verify(token, secret);
    assert.equal(verified, null, '未来のnbfを持つトークンは検証失敗すること');

    assert.throws(() => {
        jwt.verify(token, secret, { noError: false });
    }, /JWT not active yet/);
});

test('security: JWT 失効 (revoke / isRevoked)', async () => {
    const secret = 'secret-key';
    const token1 = jwt.sign({ userId: 'charlie' }, secret, { expiresIn: 3600 });
    const token2 = jwt.sign({ userId: 'david', jti: 'jti-12345' }, secret, { expiresIn: 3600 });

    assert.equal(jwt.verify(token1, secret).userId, 'charlie');
    assert.equal(jwt.verify(token2, secret).userId, 'david');

    // token1 を直接失効
    jwt.revoke(token1);
    assert.equal(jwt.isRevoked(token1), true);
    assert.equal(jwt.verify(token1, secret), null, '失効済みtoken1はnullになること');

    // token2 を jti 単位で失効
    jwt.revoke('jti-12345');
    assert.equal(jwt.isRevoked('jti-12345'), true);
    assert.equal(jwt.verify(token2, secret), null, 'jti失効済みtoken2はnullになること');
});

test('security: encrypt.timingSafeEqual (定数時間比較)', async () => {
    assert.equal(encrypt.timingSafeEqual('abcdef', 'abcdef'), true);
    assert.equal(encrypt.timingSafeEqual('abcdef', 'abcdeg'), false);
    assert.equal(encrypt.timingSafeEqual('abcdef', 'abc'), false);
    assert.equal(encrypt.timingSafeEqual('', ''), true);
    assert.equal(encrypt.timingSafeEqual(null, 'test'), false);
    assert.equal(encrypt.timingSafeEqual('test', undefined), false);
});

test('security: SSRF プライベートIPおよびメタデータアドレス判定 (isPrivateIp)', async () => {
    // プライベートIPv4 / 危険なアドレス
    assert.equal(http.isPrivateIp('127.0.0.1'), true, 'Loopback');
    assert.equal(http.isPrivateIp('10.0.0.1'), true, 'Class A');
    assert.equal(http.isPrivateIp('172.16.0.1'), true, 'Class B low');
    assert.equal(http.isPrivateIp('172.31.255.255'), true, 'Class B high');
    assert.equal(http.isPrivateIp('192.168.1.1'), true, 'Class C');
    assert.equal(http.isPrivateIp('169.254.169.254'), true, 'AWS Metadata / Link Local');
    assert.equal(http.isPrivateIp('0.0.0.0'), true, '0.0.0.0/8');
    assert.equal(http.isPrivateIp('100.64.0.1'), true, 'CGNAT');
    assert.equal(http.isPrivateIp('224.0.0.1'), true, 'Multicast');

    // パブリックIPv4
    assert.equal(http.isPrivateIp('8.8.8.8'), false, 'Google DNS');
    assert.equal(http.isPrivateIp('1.1.1.1'), false, 'Cloudflare DNS');

    // IPv6
    assert.equal(http.isPrivateIp('::1'), true, 'IPv6 Loopback');
    assert.equal(http.isPrivateIp('fe80::1'), true, 'IPv6 Link-local');
    assert.equal(http.isPrivateIp('::ffff:127.0.0.1'), true, 'IPv4-mapped IPv6 loopback');
    assert.equal(http.isPrivateIp('::ffff:8.8.8.8'), false, 'IPv4-mapped IPv6 public');
});

test('security: SSRF URL検証 (validateUrlForSsrf)', async () => {
    // 危険なURLの遮断
    const resMetadata = await http.validateUrlForSsrf('http://169.254.169.254/latest/meta-data/');
    assert.equal(resMetadata.safe, false);
    assert.match(resMetadata.reason, /private\/internal/);

    const resLocalhost = await http.validateUrlForSsrf('http://localhost:8080/admin');
    assert.equal(resLocalhost.safe, false);

    // 許可されていないプロトコル
    const resFile = await http.validateUrlForSsrf('file:///etc/passwd');
    assert.equal(resFile.safe, false);
    assert.match(resFile.reason, /Forbidden protocol/);

    // safeFetch / executeFetch での例外スロー
    await assert.rejects(async () => {
        await http.fetch('http://169.254.169.254/latest/meta-data/', { ssrfProtection: true });
    }, (err) => {
        assert.equal(err.code, 'ERR_SSRF_BLOCKED');
        return true;
    });
});

test('security: アカウントロックアウト & ブルートフォース保護 (LockoutManager)', async () => {
    const mgr = lockout.createLockoutManager({
        maxAttempts: 3,
        lockoutDurationMs: 1000,
        windowMs: 5000
    });

    const user = 'attacker_target@example.com';

    // 1回目失敗
    let res = await mgr.recordFailure(user);
    assert.equal(res.isLocked, false);
    assert.equal(res.remainingAttempts, 2);
    assert.equal(res.attempts, 1);

    // 2回目失敗
    res = await mgr.recordFailure(user);
    assert.equal(res.isLocked, false);
    assert.equal(res.remainingAttempts, 1);
    assert.equal(res.attempts, 2);

    // 3回目失敗 -> ロック発生
    res = await mgr.recordFailure(user);
    assert.equal(res.isLocked, true);
    assert.equal(res.remainingAttempts, 0);
    assert.ok(res.waitSeconds > 0);

    // check でもロック状態
    let check = await mgr.check(user);
    assert.equal(check.isLocked, true);
    assert.equal(check.remainingAttempts, 0);

    // リセット (ログイン成功など)
    await mgr.reset(user);
    check = await mgr.check(user);
    assert.equal(check.isLocked, false);
    assert.equal(check.remainingAttempts, 3);
});
