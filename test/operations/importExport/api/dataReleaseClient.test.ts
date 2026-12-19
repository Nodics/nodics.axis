import { describe, expect, it, vi } from 'vitest';

import type { AxisModuleConnection } from '../../../../src/bootstrap/publicBootstrap';
import { subscribeEmployeeSessionExpired } from '../../../../src/auth/employeeSessionEvents';
import {
  DataAdministrationRequestError,
  installDataReleases,
  parseDataReleaseExecution,
  installMediaImport,
  loadDataReleases,
  loadInitializationProfiles,
  loadImportHistory,
  loadImportHistoryForMediaCode,
  downloadDataExportMedia,
  preflightDataReleases,
  runInitializationProfile,
  uploadImportMedia,
  validateMediaImport,
} from '../../../../src/operations/importExport/api/dataReleaseClient';

const connection: AxisModuleConnection = {
  moduleName: 'import',
  instanceId: 'local:monoServer:default:1',
  endpoint: 'http://localhost:3000/nodics/import',
  environment: 'kickoffLocal',
  state: 'UP',
};
const configuration = {
  accessToken: 'employee-token',
  enterpriseCode: 'default',
  timeoutMs: 1000,
};
const mediaConnection: AxisModuleConnection = {
  moduleName: 'media',
  instanceId: 'local:monoServer:media:1',
  endpoint: 'http://localhost:3000/nodics/media',
  environment: 'kickoffLocal',
  state: 'UP',
};
const systemConnection: AxisModuleConnection = {
  moduleName: 'system',
  instanceId: 'local:monoServer:system:1',
  endpoint: 'http://localhost:3000/nodics/system',
  environment: 'kickoffLocal',
  state: 'UP',
};
const release = {
  moduleName: 'profile',
  displayName: 'Employee Profiles',
  parentModule: 'nodics.platform',
  canonicalIdentity: 'nodics.platform/modules/profile',
  dataType: 'core',
  version: '0.0.0',
  description: 'Profile baseline records',
  checksum: 'a'.repeat(64),
  status: 'UPDATE_AVAILABLE',
  readiness: {
    capabilityCode: 'profile:core',
    displayName: 'Employee Profiles',
    owningModule: 'profile',
    capabilityType: 'CORE_DATA',
    group: 'FOUNDATION_DATA',
    extendsCapability: 'profile',
    businessOutcome: 'Prepare employee identity baseline records.',
    businessStatus: 'NEEDS_ATTENTION',
    technicalStatus: 'UPDATE_AVAILABLE',
    releaseStatus: 'UPDATE_AVAILABLE',
    nextAction: 'Update release',
    blockers: [
      {
        blockerCode: 'VERSION_MISMATCH',
        code: 'VERSION_MISMATCH',
        severity: 'REPAIR_REQUIRED',
        owner: 'profile:core',
        ownerType: 'DATA_RELEASE',
        source: 'IMPORT_RELEASE_CATALOGUE',
        message: 'A newer immutable data release is available.',
        action: 'Update release',
        disabledReason: 'The installed release is behind the available source release.',
        technicalStatus: 'UPDATE_AVAILABLE',
        repair: {
          available: true,
          label: 'Update release',
          operation: 'dataRelease.install',
          action: 'UPDATE_RELEASE',
          idempotent: true,
          requiresConfirmation: false,
        },
      },
    ],
  },
};

function response(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('data release client', () => {
  it('never accepts browser transport provenance from an owner JSON payload', async () => {
    const request = vi.fn<typeof fetch>().mockImplementation((input) =>
      Promise.resolve(
        response({
          data: (input as URL).pathname.endsWith('/core')
            ? [
                {
                  ...release,
                  catalogueSource: {
                    endpoint: 'https://untrusted.invalid',
                    instanceId: 'injected',
                  },
                },
              ]
            : [],
        }),
      ),
    );
    const rows = await loadDataReleases(connection, configuration, request);
    expect(rows).toHaveLength(1);
    expect(rows[0]).not.toHaveProperty('catalogueSource');
  });
  it.each([
    { success: false },
    { acknowledged: false },
    { error: 'denied' },
    { errors: [{ code: 'ERR_IMP_00004', message: 'denied' }] },
    { code: 'ERR_AUTH_00003' },
  ])(
    'rejects contradictory HTTP 200 owner envelopes without repeating the request: %j',
    async (negative) => {
      const request = vi.fn<typeof fetch>().mockResolvedValue(
        response({
          ...negative,
          data: { dataType: 'core', tenant: 'default', releases: [release] },
        }),
      );
      await expect(
        installDataReleases(
          connection,
          configuration,
          {
            dataType: 'core',
            modules: [release.moduleName],
            expectedReleases: { [release.moduleName]: release.version },
          },
          request,
        ),
      ).rejects.toThrow();
      expect(request).toHaveBeenCalledOnce();
    },
  );

  it('parses and freezes canonical owner selection without expanding the submitted plan', async () => {
    const selection = {
      contractVersion: 1,
      requestedReleaseCodes: ['profile:core'],
      prerequisites: [
        {
          releaseCode: 'reference:base',
          moduleName: 'reference',
          dataType: 'core',
          version: '0.0.1',
          checksum: 'b'.repeat(64),
        },
      ],
    };
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      response({
        data: { dataType: 'core', tenant: 'default', releases: [release], selection },
      }),
    );
    const plan = {
      dataType: 'core' as const,
      releaseCodes: ['profile:core'],
      expectedReleases: { 'profile:core': release.version },
    };
    const result = await preflightDataReleases(
      connection,
      configuration,
      plan,
      request,
    );
    expect(result.selection).toEqual(selection);
    expect(Object.isFrozen(result.selection?.prerequisites)).toBe(true);
    expect(request.mock.calls[0]?.[1]?.body).toBe(JSON.stringify(plan));
    expect(request).toHaveBeenCalledOnce();
  });

  it.each([
    ...[
      [],
      [{ releaseCode: 'profile:core', requires: ['profile:core'] }],
      [{ releaseCode: 'foreign:core', requires: [] }],
      [{ releaseCode: 'profile:core', requires: ['foreign:base'] }],
      [
        { releaseCode: 'profile:core', requires: [] },
        { releaseCode: 'profile:core', requires: [] },
      ],
    ].map((dependencies) => ({
      contractVersion: 1,
      requestedReleaseCodes: ['profile:core'],
      prerequisites: [],
      dependencies,
    })),
    { contractVersion: 2, requestedReleaseCodes: ['profile:core'], prerequisites: [] },
    { contractVersion: 1, requestedReleaseCodes: [], prerequisites: [] },
    {
      contractVersion: 1,
      requestedReleaseCodes: ['profile:core', 'profile:core'],
      prerequisites: [],
    },
    {
      contractVersion: 1,
      requestedReleaseCodes: ['profile:core'],
      prerequisites: [
        {
          releaseCode: 'profile:core',
          moduleName: 'profile',
          dataType: 'core',
          version: '0.0.1',
          checksum: 'b'.repeat(64),
        },
      ],
    },
    {
      contractVersion: 1,
      requestedReleaseCodes: ['profile:core'],
      prerequisites: [
        {
          releaseCode: 'reference:base',
          moduleName: 'foreign',
          dataType: 'core',
          version: '0.0.1',
          checksum: 'b'.repeat(64),
        },
      ],
    },
    {
      contractVersion: 1,
      requestedReleaseCodes: ['profile:core'],
      prerequisites: [
        {
          releaseCode: 'reference:base',
          moduleName: 'reference',
          dataType: 'init',
          version: '0.0.1',
          checksum: 'b'.repeat(64),
        },
      ],
    },
  ])('rejects malformed owner plan membership without retry', async (selection) => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      response({
        data: { dataType: 'core', tenant: 'default', releases: [release], selection },
      }),
    );
    await expect(
      preflightDataReleases(
        connection,
        configuration,
        {
          dataType: 'core',
          modules: ['profile'],
          expectedReleases: { profile: release.version },
        },
        request,
      ),
    ).rejects.toThrow();
    expect(request).toHaveBeenCalledOnce();
  });

  it('retains stable HTTP status and owner code without classifying English messages', async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response({ code: 'ERR_IMP_00004', message: 'غير متاح' }, 404));
    await expect(
      loadInitializationProfiles(connection, configuration, request),
    ).rejects.toMatchObject({
      name: 'DataAdministrationRequestError',
      status: 404,
      code: 'ERR_IMP_00004',
      message: 'غير متاح',
    } satisfies Partial<DataAdministrationRequestError>);
  });
  it('correlates a delayed 401 to the exact issued identity, not a later configuration', async () => {
    const listener = vi.fn();
    const unsubscribe = subscribeEmployeeSessionExpired(listener);
    let finish: ((response: Response) => void) | undefined;
    const request = vi.fn<typeof fetch>().mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    );
    const scoped = {
      ...configuration,
      accessToken: 'old-issued-token',
      sessionGeneration: 1,
    };
    try {
      const pending = loadImportHistory(connection, scoped, request);
      scoped.accessToken = 'new-token';
      scoped.sessionGeneration = 2;
      finish?.(
        new Response(JSON.stringify({ message: 'Private raw provider error' }), {
          status: 401,
        }),
      );
      await expect(pending).rejects.toThrow(
        'Your session has expired. Sign in again; refreshed import state has not been verified.',
      );
      expect(listener).toHaveBeenCalledExactlyOnceWith({
        accessToken: 'old-issued-token',
        generation: 1,
      });
      expect(request).toHaveBeenCalledOnce();
    } finally {
      unsubscribe();
    }
  });
  it('keeps 403 permission failures local without a session invalidation', async () => {
    const listener = vi.fn();
    const unsubscribe = subscribeEmployeeSessionExpired(listener);
    try {
      const request = vi.fn<typeof fetch>().mockResolvedValue(
        new Response(JSON.stringify({ message: 'Owner permission denied' }), {
          status: 403,
        }),
      );
      await expect(
        loadImportHistory(
          connection,
          { ...configuration, sessionGeneration: 2 },
          request,
        ),
      ).rejects.toThrow();
      expect(listener).not.toHaveBeenCalled();
    } finally {
      unsubscribe();
    }
  });
  it.each([undefined, null])(
    'normalizes absent readiness %s to undefined at transport',
    async (readiness) => {
      const request = vi.fn<typeof fetch>().mockImplementation((input) =>
        Promise.resolve(
          response({
            data: (input as URL).pathname.endsWith('/core')
              ? [{ ...release, readiness }]
              : [],
          }),
        ),
      );
      const result = await loadDataReleases(connection, configuration, request);
      expect(result).toHaveLength(1);
      expect(result[0]?.readiness).toBeUndefined();
      expect(result[0]?.status).toBe('UPDATE_AVAILABLE');
    },
  );

  it('loads and parses the backend-owned catalogue', async () => {
    const fetchImplementation = vi.fn<typeof fetch>().mockImplementation((input) => {
      const pathname = (input as URL).pathname;
      return Promise.resolve(
        response({ data: pathname.endsWith('/core') ? [release] : [] }),
      );
    });

    const result = await loadDataReleases(
      connection,
      configuration,
      fetchImplementation,
    );

    expect(result[0]?.displayName).toBe('Employee Profiles');
    expect(result[0]?.status).toBe('UPDATE_AVAILABLE');
    expect(result[0]?.readiness?.businessStatus).toBe('NEEDS_ATTENTION');
    expect(result[0]?.readiness?.extendsCapability).toBe('profile');
    expect(result[0]?.readiness?.businessOutcome).toBe(
      'Prepare employee identity baseline records.',
    );
    expect(result[0]?.readiness?.blockers[0]?.action).toBe('Update release');
    expect(result[0]?.readiness?.blockers[0]?.blockerCode).toBe('VERSION_MISMATCH');
    expect(result[0]?.readiness?.blockers[0]?.severity).toBe('REPAIR_REQUIRED');
    expect(result[0]?.readiness?.blockers[0]?.ownerType).toBe('DATA_RELEASE');
    expect(result[0]?.readiness?.blockers[0]?.source).toBe('IMPORT_RELEASE_CATALOGUE');
    expect(result[0]?.readiness?.blockers[0]?.disabledReason).toContain(
      'installed release is behind',
    );
    expect(result[0]?.readiness?.blockers[0]?.technicalStatus).toBe('UPDATE_AVAILABLE');
    expect(result[0]?.readiness?.blockers[0]?.repair?.operation).toBe(
      'dataRelease.install',
    );
    const [, options] = fetchImplementation.mock.calls[0]!;
    expect(fetchImplementation).toHaveBeenCalledTimes(3);
    expect(
      fetchImplementation.mock.calls.map(([input]) => (input as URL).pathname),
    ).toEqual([
      '/nodics/import/v0/init',
      '/nodics/import/v0/core',
      '/nodics/import/v0/sample',
    ]);
    expect(new Headers(options?.headers).get('Authorization')).toBe(
      'Bearer employee-token',
    );
  });

  it('preserves backend-owned guided initialization module index', async () => {
    const fetchImplementation = vi.fn<typeof fetch>().mockResolvedValue(
      response({
        data: [
          {
            profileCode: 'localPlatformFoundation',
            label: 'Local Platform foundation',
            description: 'Install the Local Platform foundation.',
            completionMessage: 'The Local Platform foundation is ready.',
            moduleIndex: '60.99',
            destinationRole: 'PLATFORM',
            status: 'ACTION_REQUIRED',
            blocked: false,
            steps: [{ order: 1, dataType: 'init', releases: [] }],
          },
        ],
      }),
    );

    const result = await loadInitializationProfiles(
      connection,
      configuration,
      fetchImplementation,
    );

    expect(result[0]?.moduleIndex).toBe('60.99');
    expect(result[0]?.profileCode).toBe('localPlatformFoundation');
    expect(result[0]?.allowedActions).toEqual([]);
  });

  it.each([[['unknown']], [['install', 'install']], ['install'], [null]])(
    'rejects malformed owner action eligibility (%j)',
    async (allowedActions) => {
      const fetchImplementation = vi
        .fn<typeof fetch>()
        .mockImplementation(() =>
          Promise.resolve(response({ data: [{ ...release, allowedActions }] })),
        );
      await expect(
        loadDataReleases(connection, configuration, fetchImplementation),
      ).rejects.toThrow('Data operation actions are incompatible');
    },
  );

  it.each(['guided', 'release'])(
    'respects a blocked owner prerequisite in a %s preview',
    async (mode) => {
      const validation = {
        validationOnly: true,
        importExecuted: false,
        ready: false,
        reason: 'Prepare the Store before its delivery terms.',
      };
      const step = {
        dataType: 'core',
        tenant: 'default',
        releases: [release],
        validation,
      };
      const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
        response({
          data:
            mode === 'guided'
              ? { mode: 'VALIDATE', profileCode: 'commerce', results: [step] }
              : step,
        }),
      );
      const operation =
        mode === 'guided'
          ? runInitializationProfile(
              connection,
              configuration,
              'commerce',
              'validate',
              fetcher,
            )
          : preflightDataReleases(
              connection,
              configuration,
              {
                dataType: 'core',
                modules: ['profile'],
                expectedReleases: { profile: release.version },
              },
              fetcher,
            );
      await expect(operation).rejects.toThrow(validation.reason);
      expect(fetcher).toHaveBeenCalledOnce();
    },
  );

  it.each([
    { importExecuted: true },
    { validationOnly: false },
    { tenant: 'different' },
    { dataType: 'sample' },
    { totalReleases: 2 },
    { executableReleases: 1 },
  ])(
    'rejects contradictory preview evidence %j without issuing a second request',
    async (conflict) => {
      const dryRun = {
        mode: 'VALIDATE',
        validationOnly: true,
        importExecuted: false,
        dataType: 'core',
        tenant: 'default',
        totalReleases: 0,
        executableReleases: 0,
        alreadyCurrent: 0,
        blockedReleases: 0,
        summary: { install: 0, update: 0, retry: 0, skip: 0, blocked: 0, wait: 0 },
        outcomes: [],
        ...conflict,
      };
      const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
        response({
          data: { dataType: 'core', tenant: 'default', releases: [], dryRun },
        }),
      );
      await expect(
        preflightDataReleases(
          connection,
          configuration,
          {
            dataType: 'core',
            modules: ['profile'],
            expectedReleases: { profile: release.version },
          },
          fetcher,
        ),
      ).rejects.toThrow(/preview/);
      expect(fetcher).toHaveBeenCalledOnce();
    },
  );

  it('accepts only aggregate record estimates for the exact version, checksum and executable action', async () => {
    const item = {
      ...release,
      dataType: 'init',
      releaseCode: 'profile:enterpriseRoles',
      status: 'NOT_INSTALLED',
    };
    const counts = {
      version: item.version,
      checksum: item.checksum,
      create: 1,
      update: 0,
      skip: 2,
      error: 0,
      total: 3,
    };
    const check = (override: Record<string, unknown>, moduleName = 'profile') =>
      preflightDataReleases(
        connection,
        configuration,
        {
          dataType: 'init',
          modules: ['profile'],
          expectedReleases: { profile: item.version },
        },
        () =>
          Promise.resolve(
            response({
              data: {
                dataType: 'init',
                tenant: 'default',
                releases: [item],
                dryRun: {
                  mode: 'VALIDATE',
                  validationOnly: true,
                  importExecuted: false,
                  dataType: 'init',
                  tenant: 'default',
                  totalReleases: 1,
                  executableReleases: 1,
                  alreadyCurrent: 0,
                  blockedReleases: 0,
                  summary: {
                    install: 1,
                    update: 0,
                    retry: 0,
                    skip: 0,
                    blocked: 0,
                    wait: 0,
                  },
                  outcomes: [
                    {
                      releaseCode: item.releaseCode,
                      displayName: item.displayName,
                      moduleName,
                      status: item.status,
                      operation: 'INSTALL',
                      impact: 'Install roles',
                      nextAction: 'Review',
                      blockers: [],
                      recordPreview: { ...counts, ...override },
                    },
                  ],
                  messages: [],
                  publicationFollowUps: [],
                },
              },
            }),
          ),
      );
    const result = await check({ privateRows: ['never exposed'] });
    expect(result.dryRun?.outcomes[0]?.recordPreview).toEqual(counts);
    for (const invalid of [
      { total: 4 },
      { skip: -1 },
      { skip: 1.5 },
      { checksum: 'b'.repeat(64) },
      { version: '9.0.0' },
    ])
      await expect(check(invalid)).rejects.toThrow(/record preview/iu);
    await expect(check({}, 'other')).rejects.toThrow(/record preview/iu);
  });

  it('sends the same immutable selection to preflight and typed execution', async () => {
    const fetchImplementation = vi.fn<typeof fetch>().mockImplementation(() =>
      Promise.resolve(
        response({
          data: {
            dataType: 'core',
            tenant: 'default',
            releases: [release],
            dryRun: {
              mode: 'VALIDATE',
              validationOnly: true,
              importExecuted: false,
              dataType: 'core',
              tenant: 'default',
              totalReleases: 1,
              executableReleases: 1,
              alreadyCurrent: 0,
              blockedReleases: 0,
              summary: {
                install: 0,
                update: 1,
                retry: 0,
                skip: 0,
                blocked: 0,
                wait: 0,
              },
              outcomes: [
                {
                  releaseCode: 'profile:core',
                  displayName: 'Employee Profiles',
                  moduleName: 'profile',
                  status: 'UPDATE_AVAILABLE',
                  operation: 'UPDATE',
                  impact: 'Installed release will be updated to the available version.',
                  nextAction: 'Update release',
                  blockers: release.readiness.blockers,
                },
              ],
              publicationFollowUps: [
                {
                  releaseCode: 'profile:core',
                  displayName: 'Employee Profiles',
                  moduleName: 'profile',
                  publicationPolicy: 'REQUIRED',
                  initialPublicationPolicy: 'ADMIN_INITIATED',
                  sourceRole: 'WCMS_STAGED',
                  targetRole: 'WCMS_ONLINE',
                  siteCode: 'axis',
                  catalogCode: 'axis',
                  workflowRequired: true,
                  nextAction: 'Import release, then request publication approval',
                  impact:
                    'Imported data remains staged until governed publication makes it Online.',
                },
              ],
              messages: [
                'Dry-run validated the selected release plan. No data was imported.',
              ],
            },
            importRun: 'run-1',
          },
        }),
      ),
    );
    const plan = {
      dataType: 'core' as const,
      modules: ['profile'],
      expectedReleases: { profile: '1.2.0' },
    };

    const dryRunResult = await preflightDataReleases(
      connection,
      configuration,
      plan,
      fetchImplementation,
    );
    await installDataReleases(connection, configuration, plan, fetchImplementation);

    expect(dryRunResult.dryRun?.summary.update).toBe(1);
    expect(dryRunResult.dryRun?.outcomes[0]?.operation).toBe('UPDATE');
    expect(dryRunResult.dryRun?.publicationFollowUps[0]?.targetRole).toBe(
      'WCMS_ONLINE',
    );
    expect(dryRunResult.dryRun?.messages[0]).toContain('No data was imported');
    expect((fetchImplementation.mock.calls[0]?.[0] as URL).pathname).toBe(
      '/nodics/import/v0/core/validate',
    );
    expect((fetchImplementation.mock.calls[1]?.[0] as URL).pathname).toBe(
      '/nodics/import/v0/core/install',
    );
    expect(fetchImplementation.mock.calls[1]?.[1]?.body).toBe(JSON.stringify(plan));
  });

  it('allows long-running governed data release mutations to finish', async () => {
    const fetchImplementation = vi.fn<typeof fetch>().mockResolvedValue(
      response({
        data: {
          dataType: 'sample',
          tenant: 'default',
          releases: [release],
        },
      }),
    );
    const timerSpy = vi.spyOn(globalThis, 'setTimeout');
    const plan = {
      dataType: 'sample' as const,
      modules: ['nexus.web'],
      expectedReleases: { 'nexus.web:nexusCorporateSite': '0.0.7' },
    };

    await installDataReleases(connection, configuration, plan, fetchImplementation);

    expect(timerSpy).toHaveBeenCalledWith(expect.any(Function), 180_000);
    timerSpy.mockRestore();
  });

  it('rejects incompatible catalogue states and returns bounded authorization errors', async () => {
    await expect(
      loadDataReleases(
        connection,
        configuration,
        vi.fn<typeof fetch>().mockImplementation((input) => {
          const pathname = (input as URL).pathname;
          return Promise.resolve(
            response({
              data: pathname.endsWith('/core')
                ? [{ ...release, status: 'SECRET_STATE' }]
                : [],
            }),
          );
        }),
      ),
    ).rejects.toThrow('incompatible');

    await expect(
      loadDataReleases(
        connection,
        configuration,
        vi.fn<typeof fetch>().mockResolvedValue(response({}, 403)),
      ),
    ).rejects.toThrow('not authorized');
  });

  it.each([
    {
      source: { created: '2026-11-13T12:18:57.410Z' },
      expected: '2026-11-13T12:18:57.410Z',
    },
    {
      source: { startedAt: '2026-11-13T12:18:53.957Z' },
      expected: '2026-11-13T12:18:53.957Z',
    },
    {
      source: {
        createdAt: '2026-11-13T12:00:00.000Z',
        created: '2026-11-13T12:18:57.410Z',
      },
      expected: '2026-11-13T12:00:00.000Z',
    },
  ])(
    'preserves owner history timestamps for display and combined ordering ($expected)',
    async ({ source, expected }) => {
      const result = await loadImportHistory(
        connection,
        configuration,
        vi.fn<typeof fetch>().mockResolvedValue(
          response({
            data: [{ runId: 'recent-run', status: 'COMPLETED', ...source }],
          }),
        ),
      );
      expect(result[0]?.createdAt).toBe(expected);
    },
  );

  it('loads bounded import history without accepting diagnostic fields', async () => {
    const result = await loadImportHistory(
      connection,
      configuration,
      vi.fn<typeof fetch>().mockResolvedValue(
        response({
          data: [
            {
              runId: 'run-1',
              status: 'COMPLETED',
              dataType: 'core',
              modules: ['profile'],
              summary: {
                recordsRead: 10,
                recordsSucceeded: 9,
                recordsFailed: 1,
              },
              failures: [
                {
                  fileName: 'tenant.csv',
                  recordKey: 'testOne',
                  schemaName: 'tenant',
                  operation: 'saveAll',
                  error: {
                    code: 'ERR_TEST_IMPORT',
                    message: 'Synthetic row failure',
                    stack: 'must not pass',
                  },
                  internalAbsolutePath: '/must/not/pass',
                },
              ],
              stack: 'must not pass',
            },
          ],
        }),
      ),
    );

    expect(result).toEqual([
      {
        runId: 'run-1',
        status: 'COMPLETED',
        dataType: 'core',
        modules: ['profile'],
        summary: {
          recordsRead: 10,
          recordsSucceeded: 9,
          recordsFailed: 1,
        },
        failures: [
          {
            fileName: 'tenant.csv',
            recordKey: 'testOne',
            schemaName: 'tenant',
            operation: 'saveAll',
            error: {
              code: 'ERR_TEST_IMPORT',
              message: 'Synthetic row failure',
            },
          },
        ],
      },
    ]);
    expect(JSON.stringify(result)).not.toContain('stack');
    expect(JSON.stringify(result)).not.toContain('internalAbsolutePath');
  });

  it('loads media-specific import history through a sanitized mediaCode query', async () => {
    const fetchImplementation = vi.fn<typeof fetch>().mockResolvedValue(
      response({
        data: [
          {
            runId: 'media-import-run-1',
            status: 'COMPLETED',
            dataType: 'media',
            modules: ['catalog'],
            sourceName: 'media:tenant-upload',
            providerPath: '/must/not/pass',
          },
        ],
      }),
    );

    const result = await loadImportHistoryForMediaCode(
      connection,
      configuration,
      'tenant-upload',
      fetchImplementation,
    );

    const requestUrl = fetchImplementation.mock.calls[0]?.[0] as URL;
    expect(requestUrl.pathname).toBe('/nodics/import/v0/run/history');
    expect(requestUrl.searchParams.get('mediaCode')).toBe('tenant-upload');
    expect(requestUrl.searchParams.get('limit')).toBe('10');
    expect(result).toEqual([
      {
        runId: 'media-import-run-1',
        status: 'COMPLETED',
        dataType: 'media',
        modules: ['catalog'],
      },
    ]);
    expect(JSON.stringify(result)).not.toContain('sourceName');
    expect(JSON.stringify(result)).not.toContain('/must/not/pass');
  });

  it('uploads import media without overriding the browser multipart boundary', async () => {
    const fetchImplementation = vi.fn<typeof fetch>().mockResolvedValue(
      response({
        result: {
          code: 'tenant-upload',
          name: 'tenant.csv',
          originalFileName: 'tenant.csv',
          extension: 'csv',
          sizeBytes: 32,
          checksum: 'b'.repeat(64),
          status: 'READY',
        },
      }),
    );
    const file = new File(['code,description\n'], 'tenant.csv', { type: 'text/csv' });

    const result = await uploadImportMedia(
      mediaConnection,
      configuration,
      file,
      {
        enterpriseCode: 'default',
        moduleName: 'profile',
        schemaName: 'tenant',
        tenantCode: 'default',
      },
      fetchImplementation,
    );

    expect(result.mediaCode).toBe('tenant-upload');
    expect((fetchImplementation.mock.calls[0]?.[0] as URL).pathname).toBe(
      '/nodics/media/v0/storage/upload',
    );
    const headers = new Headers(fetchImplementation.mock.calls[0]?.[1]?.headers);
    expect(headers.get('Content-Type')).toBeNull();
    const body = fetchImplementation.mock.calls[0]?.[1]?.body;
    expect(body).toBeInstanceOf(FormData);
    expect((body as FormData).get('folderCode')).toBe('importSources');
    expect((body as FormData).get('formatCode')).toBe('importFile');
    expect((body as FormData).get('enterpriseCode')).toBe('default');
    expect((body as FormData).get('tenantCode')).toBe('default');
    expect((body as FormData).get('moduleName')).toBe('profile');
    expect((body as FormData).get('schemaName')).toBe('tenant');
  });

  it('validates and installs media imports through the system import route', async () => {
    const fetchImplementation = vi.fn<typeof fetch>().mockImplementation(() =>
      Promise.resolve(
        response({
          code: 'SUC_IMP_00000',
          responseCode: '200',
          message: 'Data successfully processed',
          validationOnly: true,
          importRun: {
            runId: 'media-validation-1',
            status: 'VALIDATED',
            modules: ['profile'],
            summary: {
              recordsRead: 1,
              recordsFinalized: 1,
              recordsDispatched: 0,
              recordsSucceeded: 0,
            },
            stack: 'must not pass',
          },
          mediaSource: { mediaCode: 'tenant-upload', name: 'tenant.csv' },
        }),
      ),
    );

    await validateMediaImport(
      connection,
      configuration,
      {
        mediaCode: 'tenant-upload',
        moduleName: 'profile',
        schemaName: 'tenant',
        operation: 'saveAll',
      },
      fetchImplementation,
    );
    const installResult = await installMediaImport(
      connection,
      configuration,
      {
        mediaCode: 'tenant-upload',
        moduleName: 'profile',
        schemaName: 'tenant',
        operation: 'saveAll',
      },
      fetchImplementation,
    );

    expect(installResult.importRun?.runId).toBe('media-validation-1');
    expect(installResult.importRun?.summary?.recordsRead).toBe(1);
    expect(JSON.stringify(installResult)).not.toContain('stack');
    expect((fetchImplementation.mock.calls[0]?.[0] as URL).pathname).toBe(
      '/nodics/import/v0/media',
    );
    expect(fetchImplementation.mock.calls[0]?.[1]?.body).toContain(
      '"validateOnly":true',
    );
    expect(fetchImplementation.mock.calls[0]?.[1]?.body).toContain(
      '"moduleName":"profile"',
    );
    expect(fetchImplementation.mock.calls[0]?.[1]?.body).toContain(
      '"schemaName":"tenant"',
    );
    expect(fetchImplementation.mock.calls[0]?.[1]?.body).not.toContain(
      'definitionCode',
    );
    expect(fetchImplementation.mock.calls[1]?.[1]?.body).toContain(
      '"importFinalizeData":true',
    );
    expect(fetchImplementation.mock.calls[1]?.[1]?.body).not.toContain(
      'definitionCode',
    );
  });

  it('downloads generated export media through the nMedia download route', async () => {
    const fetchImplementation = vi.fn<typeof fetch>().mockResolvedValue(
      new Response('{}', {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Content-Disposition': 'attachment; filename="address-export.json"',
        },
      }),
    );

    const result = await downloadDataExportMedia(
      systemConnection,
      configuration,
      {
        mediaCode: 'address-export-1',
        name: 'address-export-1',
        originalFileName: 'address-export.json',
        accessUrl: '/nodics/media/v0/content/address-export-1',
      },
      fetchImplementation,
    );

    expect(result.fileName).toBe('address-export.json');
    expect((fetchImplementation.mock.calls[0]?.[0] as URL).pathname).toBe(
      '/nodics/media/v0/download/address-export-1',
    );
    const headers = new Headers(fetchImplementation.mock.calls[0]?.[1]?.headers);
    expect(headers.get('Authorization')).toBe('Bearer employee-token');
  });

  it('reports export download HTTP failures as media service failures', async () => {
    await expect(
      downloadDataExportMedia(
        systemConnection,
        configuration,
        {
          mediaCode: 'address-export-1',
          name: 'address-export-1',
          originalFileName: 'address-export.json',
        },
        vi.fn<typeof fetch>().mockResolvedValue(new Response('', { status: 404 })),
      ),
    ).rejects.toThrow('Media service returned HTTP 404');
  });

  it('returns bounded nested import failure details from failed media imports', async () => {
    await expect(
      validateMediaImport(
        systemConnection,
        configuration,
        {
          mediaCode: 'tenant-upload',
          moduleName: 'profile',
          schemaName: 'tenant',
          operation: 'saveAll',
        },
        vi.fn<typeof fetch>().mockResolvedValue(
          response(
            {
              responseCode: '400',
              code: 'ERR_IMP_00000',
              name: 'DataImportError',
              message: 'Import processing completed with errors',
              errors: [
                {
                  code: 'ERR_TEST_IMPORT',
                  message: 'Tenant row failed validation',
                  contexts: [{ recordKey: 'testOne' }],
                },
              ],
            },
            400,
          ),
        ),
      ),
    ).rejects.toThrow(
      'Import processing completed with errors: ERR_TEST_IMPORT: Tenant row failed validation',
    );
  });
});

describe('owner-verified Sample repair', () => {
  const receipt = {
    code: 'releaseExecution_' + 'a'.repeat(64),
    planHash: 'b'.repeat(64),
    revision: 3,
    dataType: 'sample',
    status: 'UNCERTAIN',
    steps: [
      {
        releaseCode: 'owner:prerequisite',
        version: '0.0.8',
        checksum: 'e'.repeat(64),
        status: 'SKIPPED',
      },
      {
        releaseCode: 'owner:sample',
        version: '0.0.0',
        checksum: 'c'.repeat(64),
        status: 'RUNNING',
      },
    ],
    completed: 1,
    total: 2,
    canContinue: true,
    releaseCodes: ['owner:prerequisite', 'owner:sample'],
    expectedReleases: { 'owner:prerequisite': '0.0.8', 'owner:sample': '0.0.0' },
    automaticRetry: false,
    nextAction: 'Inspect the original preparation.',
  };
  const command = {
    releaseCode: 'owner:sample',
    planHash: receipt.planHash,
    checksum: 'c'.repeat(64),
    proofDigest: 'd'.repeat(64),
    expectedExecutionRevision: 3,
    expectedInstallationRevision: 2,
  };
  const ownerRecovery = {
    label: 'Complete the verified members',
    retainedCount: 1,
    missingCount: 2,
    command,
  };

  it('uses the running step even when an already current dependency comes later', () => {
    const reordered = {
      ...receipt,
      releaseCodes: [...receipt.releaseCodes].reverse(),
      steps: [...receipt.steps].reverse(),
      ownerRecovery,
    };
    const result = parseDataReleaseExecution(reordered);
    expect(result.stepStates).toEqual(['RUNNING', 'SKIPPED']);
    expect(result.ownerRecovery).toEqual(ownerRecovery);
    for (const change of [
      { steps: [] },
      { steps: receipt.steps },
      { completed: 2 },
      { status: 'READY' },
    ]) {
      const inconsistent = parseDataReleaseExecution({ ...reordered, ...change });
      expect(inconsistent.canContinue).toBe(false);
      expect(inconsistent.ownerRecovery).toBeUndefined();
    }
  });

  it('retains the exact signed action for the original uncertain receipt', () => {
    const result = parseDataReleaseExecution({ ...receipt, ownerRecovery });
    expect(result.ownerRecovery).toEqual(ownerRecovery);
    expect(Object.isFrozen(result.ownerRecovery?.command)).toBe(true);
  });

  it('keeps mismatched and unqualified receipts readable without a recovery action', () => {
    const cases = [
      { ...receipt, ownerRecovery, canContinue: false },
      { ...receipt, ownerRecovery, status: 'READY' },
      { ...receipt, ownerRecovery, dataType: 'core' },
      { ...receipt, ownerRecovery, revision: 4 },
      { ...receipt, ownerRecovery, steps: [] },
      {
        ...receipt,
        ownerRecovery,
        steps: [receipt.steps[0], { ...receipt.steps[1], checksum: 'e'.repeat(64) }],
      },
      ...[
        { releaseCode: 'owner:other' },
        { releaseCode: 'owner:prerequisite' },
        { proofDigest: 'short' },
        { planHash: 'f'.repeat(64) },
        { expectedInstallationRevision: 0 },
        { extra: 'unrecognized' },
      ].map((change) => ({
        ...receipt,
        ownerRecovery: { ...ownerRecovery, command: { ...command, ...change } },
      })),
      { ...receipt, ownerRecovery: { ...ownerRecovery, missingCount: -1 } },
    ];
    for (const entry of cases) {
      const parsed = parseDataReleaseExecution(entry);
      expect(parsed.code).toBe(receipt.code);
      expect(parsed.ownerRecovery).toBeUndefined();
    }
  });
});
