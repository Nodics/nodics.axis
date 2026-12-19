import { describe, expect, it, vi } from 'vitest';

import {
  authenticateEmployee,
  logoutEmployee,
  restoreEmployeeSession,
} from '../../src/auth/employeeAuthClient';
import { AxisApiError } from '../../src/localization/axisApiError';

describe('employee authentication client', () => {
  it.each([
    { success: false },
    { code: 'ERR_AUTH_00001' },
    { code: 'SUC_AUTH_00000' },
    { data: {} },
  ])(
    'does not admit a token alongside failed or ambiguous evidence %j',
    async (failure) => {
      const request = vi.fn<typeof fetch>().mockResolvedValue(
        new Response(
          JSON.stringify({
            ...failure,
            result: { authToken: 'unconfirmed', loginId: 'operator' },
          }),
        ),
      );
      await expect(
        authenticateEmployee(
          'https://profile.example.com',
          'enterprise-a',
          'operator',
          'secret',
          10000,
          request,
        ),
      ).rejects.toThrow('authentication response');
    },
  );

  it('distinguishes admissions with a reused token in the same millisecond', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1000);
    try {
      const request = vi.fn<typeof fetch>().mockImplementation(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              result: { authToken: 'same-token', loginId: 'operator' },
            }),
            { status: 200 },
          ),
        ),
      );
      const first = await authenticateEmployee(
        'https://profile.example.com',
        'enterprise-a',
        'operator',
        'secret',
        10000,
        request,
      );
      const second = await authenticateEmployee(
        'https://profile.example.com',
        'enterprise-a',
        'operator',
        'secret',
        10000,
        request,
      );
      expect(second.accessToken).toBe(first.accessToken);
      expect(second.generation).toBeGreaterThan(first.generation);
    } finally {
      clock.mockRestore();
    }
  });
  it('sends employee credentials only to Profile in the JSON body', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 'SUC_AUTH_00001',
          result: { authToken: 'access-token', loginId: 'operator' },
        }),
        { status: 200 },
      ),
    );
    const session = await authenticateEmployee(
      'https://profile.example.com',
      'enterprise-a',
      'operator',
      'secret',
      10_000,
      request,
    );
    expect(session.accessToken).toBe('access-token');
    expect(session.loginId).toBe('operator');
    const [url, options] = request.mock.calls[0] ?? [];
    expect(url instanceof URL ? url.pathname : '').toBe(
      '/nodics/profile/v0/employee/browser/authenticate',
    );
    expect(options?.credentials).toBe('include');
    expect(new Headers(options?.headers).get('x-enterprise-code')).toBe('enterprise-a');
    expect(options?.body).toBe(
      JSON.stringify({ loginId: 'operator', password: 'secret' }),
    );
    expect(
      url instanceof URL ? url.href : typeof url === 'string' ? url : url?.url,
    ).not.toContain('secret');
  });

  it('revokes the HttpOnly browser session during logout', async () => {
    document.cookie = 'nodics_axis_csrf=csrf-token; Path=/';
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ code: 'SUC_AUTH_00000', result: true }), {
        status: 200,
      }),
    );
    await logoutEmployee(
      'https://profile.example.com',
      'enterprise-a',
      'nodics_axis_csrf',
      10_000,
      request,
    );
    const [, options] = request.mock.calls[0] ?? [];
    expect(new Headers(options?.headers).get('X-CSRF-Token')).toBe('csrf-token');
    expect(new Headers(options?.headers).get('x-enterprise-code')).toBe('enterprise-a');
    expect(options?.credentials).toBe('include');
    expect(options?.body).toBe('{}');
  });

  it('still asks Profile to acknowledge logout after another application removed the cookie', async () => {
    document.cookie = 'nodics_axis_csrf=; Max-Age=0; Path=/';
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ code: 'SUC_AUTH_00000', result: true }), {
        status: 200,
      }),
    );
    await logoutEmployee(
      'https://profile.example.com',
      'enterprise-a',
      'nodics_axis_csrf',
      10000,
      request,
    );
    expect(request).toHaveBeenCalledTimes(1);
    const [, options] = request.mock.calls[0]!;
    expect(new Headers(options?.headers).get('X-CSRF-Token')).toBe('');
    expect(options?.credentials).toBe('include');
    request.mockResolvedValue(new Response('{}', { status: 401 }));
    await expect(
      logoutEmployee(
        'https://profile.example.com',
        'enterprise-a',
        'nodics_axis_csrf',
        10000,
        request,
      ),
    ).rejects.toThrow('secure logout');
    expect(request).toHaveBeenCalledTimes(2);
  });

  it.each([
    { code: 'SUC_AUTH_00000', result: false },
    { code: 'SUC_AUTH_00000', result: true, failed: true },
    { code: 'SUC_AUTH_00000', result: true, data: false },
    { code: 'SUC_AUTH_00000', result: true, errors: ['unconfirmed'] },
    { code: 'ERR_AUTH_00001', result: true },
    { result: true },
    {},
    null,
    '<html>upstream unavailable</html>',
  ])(
    'retains uncertain logout on a contradictory HTTP200 response: %j',
    async (body) => {
      const request = vi.fn<typeof fetch>().mockResolvedValue(
        new Response(typeof body === 'string' ? body : JSON.stringify(body), {
          status: 200,
        }),
      );
      await expect(
        logoutEmployee(
          'https://profile.example.com',
          'enterprise-a',
          'nodics_axis_csrf',
          10000,
          request,
        ),
      ).rejects.toThrow('secure logout');
      expect(request).toHaveBeenCalledTimes(1);
    },
  );

  it('does not misreport browser-session failures as invalid credentials', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 'ERR_AUTH_00001',
          message: 'Invalid or expired authorization token',
        }),
        { status: 401 },
      ),
    );
    await expect(
      authenticateEmployee(
        'https://profile.example.com',
        'enterprise-a',
        'operator',
        'correct-password',
        10_000,
        request,
      ),
    ).rejects.toThrow('We could not sign you in. Try again');
  });

  it('preserves allow-listed structured localization metadata for the UI', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 'ERR_AUTH_00002',
          message: 'Invalid authentication parameters',
          messageKey: 'auth.invalidCredentials',
          messageParameters: {},
          messageExposure: 'PUBLIC',
        }),
        { status: 401 },
      ),
    );
    const failure = await authenticateEmployee(
      'https://profile.example.com',
      'enterprise-a',
      'operator',
      'wrong-password',
      10_000,
      request,
    ).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(AxisApiError);
    expect(failure).toMatchObject({
      code: 'ERR_AUTH_00002',
      messageKey: 'auth.invalidCredentials',
      messageExposure: 'PUBLIC',
    });
  });

  it('restores an employee session without exposing the refresh credential', async () => {
    document.cookie = 'nodics_axis_csrf=restore-csrf; Path=/';
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 'SUC_AUTH_00000',
          result: { authToken: 'rotated-access', loginId: 'operator' },
        }),
        { status: 200 },
      ),
    );

    const session = await restoreEmployeeSession(
      'https://profile.example.com',
      'enterprise-a',
      'nodics_axis_csrf',
      10_000,
      request,
    );

    expect(session).toMatchObject({
      accessToken: 'rotated-access',
      loginId: 'operator',
    });
    const [url, options] = request.mock.calls[0] ?? [];
    expect(url instanceof URL ? url.pathname : '').toBe(
      '/nodics/profile/v0/employee/browser/restore',
    );
    expect(new Headers(options?.headers).get('X-CSRF-Token')).toBe('restore-csrf');
    expect(new Headers(options?.headers).get('x-enterprise-code')).toBe('enterprise-a');
    expect(options?.credentials).toBe('include');
  });

  it('rejects logout when Profile does not revoke the browser session', async () => {
    document.cookie = 'nodics_axis_csrf=csrf-token; Path=/';
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 503 }));
    await expect(
      logoutEmployee(
        'https://profile.example.com',
        'enterprise-a',
        'nodics_axis_csrf',
        10_000,
        request,
      ),
    ).rejects.toThrow('secure logout');
  });
});
