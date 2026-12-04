import { describe, expect, it } from 'vitest';

import { buildRuntimeConfig, loadBrowserTls } from '../../vite.config';

const validEnvironment = {
  AXIS_BACKOFFICE_BASE_URL: 'https://backoffice.example.com/',
  AXIS_LOCATION_BASE_URL: 'https://location.example.com/nodics/locationMap/',
  AXIS_WASTE_API_BASE_URL: 'https://waste.example.com/nodics/wasteApi/',
  AXIS_ENTERPRISE_CODE: 'default',
  AXIS_PROJECT_CODE: 'nodics.kickoff',
  AXIS_CLIENT_CONTRACT_VERSION: '1',
  AXIS_REQUEST_TIMEOUT_MS: '10000',
  AXIS_BROWSER_SESSION_TIMEOUT_MS: '15000',
  AXIS_BROWSER_SESSION_CSRF_COOKIE_NAME: 'nodics_axis_csrf',
  AXIS_ASSISTANT_MAXIMUM_EVENT_BYTES: '65536',
  AXIS_ASSISTANT_RECONNECT_WINDOW_MS: '120000',
  AXIS_ASSISTANT_IDLE_TIMEOUT_MS: '45000',
};

describe('Axis environment configuration', () => {
  it('maps explicit public environment values into the runtime contract', () => {
    expect(buildRuntimeConfig(validEnvironment)).toEqual({
      backofficeBaseUrl: 'https://backoffice.example.com',
      locationBaseUrl: 'https://location.example.com/nodics/locationMap',
      wasteApiBaseUrl: 'https://waste.example.com/nodics/wasteApi',
      enterpriseCode: 'default',
      projectCode: 'nodics.kickoff',
      clientContractVersion: 1,
      requestTimeoutMs: 10000,
      browserSessionTimeoutMs: 15000,
      publicDiscoveryRetryWindowMs: 300_000,
      browserSessionCsrfCookieName: 'nodics_axis_csrf',
      assistantMaximumEventBytes: 65536,
      assistantReconnectWindowMs: 120000,
      assistantIdleTimeoutMs: 45000,
    });
  });

  it.each([
    ['missing enterprise code', { ...validEnvironment, AXIS_ENTERPRISE_CODE: '' }],
    ['missing project code', { ...validEnvironment, AXIS_PROJECT_CODE: '' }],
    [
      'credential-bearing BackOffice URL',
      {
        ...validEnvironment,
        AXIS_BACKOFFICE_BASE_URL: 'https://user:secret@example.com',
      },
    ],
    [
      'credential-bearing Location URL',
      {
        ...validEnvironment,
        AXIS_LOCATION_BASE_URL: 'https://user:secret@example.com/nodics/locationMap',
      },
    ],
    [
      'credential-bearing Waste API URL',
      {
        ...validEnvironment,
        AXIS_WASTE_API_BASE_URL: 'https://user:secret@example.com/nodics/wasteApi',
      },
    ],
    [
      'invalid contract version',
      { ...validEnvironment, AXIS_CLIENT_CONTRACT_VERSION: 'latest' },
    ],
    [
      'timeout above the runtime boundary',
      { ...validEnvironment, AXIS_REQUEST_TIMEOUT_MS: '600001' },
    ],
    [
      'browser session restore timeout above the runtime boundary',
      { ...validEnvironment, AXIS_BROWSER_SESSION_TIMEOUT_MS: '60001' },
    ],
  ])('rejects %s', (_caseName, environment) => {
    expect(() => buildRuntimeConfig(environment)).toThrow();
  });
});

it('uses the existing pair of private Nodics TLS launch paths', () => {
  expect(loadBrowserTls({})).toBeUndefined();
  expect(() => loadBrowserTls({ NODICS_HTTPS_KEY_FILE: '/private/test.key' })).toThrow(
    'Supply both Nodics HTTPS launch paths',
  );
});
