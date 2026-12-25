import assert from "node:assert/strict";
import test from "node:test";
import { deviceLabel } from "../../packages/react/src/manage/session-device.ts";
import { googleReauthCallback, parsePendingReauth, pendingFlag } from "../../packages/react/src/manage/pending-reauth-state.ts";

test("session labels treat iPhone and iPad user agents as iOS", () => {
  assert.equal(
    deviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"),
    "Safari on iOS",
  );
  assert.equal(
    deviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.6099.119 Mobile/15E148 Safari/604.1"),
    "Chrome on iOS",
  );
  assert.equal(
    deviceLabel("Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1"),
    "Safari on iOS",
  );
  assert.equal(
    deviceLabel("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15"),
    "Safari on macOS",
  );
});

test("pending Google reauth is bound to a user id and success callback", () => {
  assert.deepEqual(
    parsePendingReauth(JSON.stringify({ userId: "user-1", action: true }), pendingFlag),
    { userId: "user-1", action: true },
  );
  assert.equal(parsePendingReauth("1", pendingFlag), null);
  assert.equal(parsePendingReauth(JSON.stringify({ action: true }), pendingFlag), null);
  assert.equal(googleReauthCallback("/security"), "/security?reauth=google");
  assert.equal(googleReauthCallback("/account?tab=security"), "/account?tab=security&reauth=google");
});
