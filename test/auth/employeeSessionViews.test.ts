/** Browser session markers are presentation hints. These tests use synthetic, noncredential values. */
import { afterEach, expect, it, vi } from 'vitest';
import {
  beforeEmployeeSessionRestore,
  bindEmployeeSessionView,
  confirmEmployeeViewLogout,
  currentEmployeeSessionMarker,
  currentEmployeeSessionView,
  employeeSessionViewKey,
  subscribeEmployeeViewRetirement,
} from '../../src/auth/employeeSessionViews';

const key = employeeSessionViewKey(
  'https://axis.test/platform',
  'https://profile.test',
  'csrf',
);
afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

it('joins the existing admission only after restore and reconciles an acknowledged sign-out after a suspended tab resumes', () => {
  const sender = bindEmployeeSessionView(key)!;
  const receiver = bindEmployeeSessionView(key, {
    prior: currentEmployeeSessionMarker(key),
  })!;
  expect(sender).toEqual(receiver);
  expect(sender.marker).toMatch(/^[a-f0-9-]{36}$/u);
  let proof = true;
  const retire = vi.fn();
  const stop = subscribeEmployeeViewRetirement(receiver, () => proof, retire);
  window.dispatchEvent(
    new StorageEvent('storage', {
      key,
      newValue: 'pretend',
      storageArea: window.localStorage,
    }),
  );
  expect(retire).not.toHaveBeenCalled();
  confirmEmployeeViewLogout(sender);
  window.dispatchEvent(new Event('pageshow'));
  expect(retire).not.toHaveBeenCalled();
  proof = false;
  window.dispatchEvent(new Event('pageshow'));
  expect(retire).toHaveBeenCalledOnce();
  stop();
  window.dispatchEvent(new Event('pageshow'));
  expect(retire).toHaveBeenCalledOnce();
  expect(() => bindEmployeeSessionView(key, { prior: sender.marker })).toThrow(
    /session changed/i,
  );
});

it('keeps new admissions and separate deployments independent of delayed acknowledgements', () => {
  const old = bindEmployeeSessionView(key)!;
  const otherKey = employeeSessionViewKey(
    'https://axis.test/other',
    'https://profile.test',
    'csrf',
  );
  const separate = bindEmployeeSessionView(otherKey)!;
  const fresh = bindEmployeeSessionView(key)!;
  expect(fresh.marker).not.toBe(old.marker);
  const retire = vi.fn();
  const stop1 = subscribeEmployeeViewRetirement(fresh, () => false, retire);
  const stop2 = subscribeEmployeeViewRetirement(separate, () => false, retire);
  confirmEmployeeViewLogout(old);
  window.dispatchEvent(new Event('pageshow'));
  expect(retire).not.toHaveBeenCalled();
  expect(currentEmployeeSessionView(old)).toBe(false);
  expect(currentEmployeeSessionView(fresh)).toBe(true);
  expect(currentEmployeeSessionView(separate)).toBe(true);
  expect(() => bindEmployeeSessionView(key, { prior: old.marker })).toThrow(
    /session changed/i,
  );
  stop1();
  stop2();
});

it('retains ordinary authenticated operation when marker storage is unavailable', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('Storage unavailable');
  });
  expect(bindEmployeeSessionView(key)).toBeUndefined();
  expect(currentEmployeeSessionView(undefined)).toBe(true);
  expect(() => confirmEmployeeViewLogout(undefined)).not.toThrow();
});

it('accepts a fresh Profile restore after a prior retirement, and rejects a restore crossing that retirement', () => {
  const original = bindEmployeeSessionView(key)!;
  const pending = beforeEmployeeSessionRestore(key);
  confirmEmployeeViewLogout(original);
  expect(() => bindEmployeeSessionView(key, pending)).toThrow(/session changed/i);
  const later = bindEmployeeSessionView(key, beforeEmployeeSessionRestore(key))!;
  expect(later.marker).not.toBe(original.marker);
  expect(currentEmployeeSessionView(later)).toBe(true);
});
