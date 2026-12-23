import { describe, expect, it, vi } from 'vitest';

import {
  AuthenticatedBootstrapUnavailableError,
  parseBackendWorkspace,
  parseEmployeePolicy,
  parsePublicBootstrap,
  parseWorkbenchSchemaDiscovery,
  loadAuthenticatedBootstrap,
  loadOperationalReadiness,
  loadPublicBootstrap,
  selectModuleConnection,
} from '../../src/bootstrap/publicBootstrap';

describe('module-owned Workbench schema discovery', () => {
  it('accepts only an inert same-module GET descriptor', () => {
    const descriptor = { path: '/business/products/schemas', apiVersion: 'v0' };
    expect(parseWorkbenchSchemaDiscovery(descriptor)).toEqual(descriptor);
    expect(Object.isFrozen(parseWorkbenchSchemaDiscovery(descriptor))).toBe(true);
  });
  it.each([
    null,
    [],
    {},
    { path: '/schemas' },
    { path: '/schemas', apiVersion: 'latest' },
    { path: '/schemas', apiVersion: 'v1000' },
    { path: '/schemas', apiVersion: 'v0', moduleName: 'foreign' },
    { path: '/schemas', apiVersion: 'v0', method: 'POST' },
    { path: '/schemas', apiVersion: 'v0', headers: {} },
    ...[
      'https://foreign.test/schemas',
      '//foreign.test/schemas',
      '/../schemas',
      '/%2e%2e/schemas',
      '/schemas?tenant=foreign',
      '/schemas#fragment',
      '/schemas/{id}',
      '/schemas/:id',
      '/',
      '/schemas/',
      '/' + 'a'.repeat(256),
    ].map((path) => ({ path, apiVersion: 'v0' })),
  ])('rejects invalid discovery metadata %#', (value) => {
    expect(() => parseWorkbenchSchemaDiscovery(value)).toThrow();
  });
});

describe('authenticated bootstrap read-only recovery classification', () => {
  it.each([408, 429, 502, 503, 504])(
    'classifies HTTP %i as a transient owner read',
    async (status) => {
      const fetcher = vi
        .fn<typeof fetch>()
        .mockResolvedValue(
          new Response(null, { status, headers: { 'Retry-After': '30' } }),
        );
      await expect(
        loadAuthenticatedBootstrap(
          'https://owner.example.test',
          1,
          'fixture-access',
          1000,
          fetcher,
        ),
      ).rejects.toMatchObject({ retryAfterMs: 30_000 });
      expect(fetcher).toHaveBeenCalledOnce();
      expect(fetcher.mock.calls[0]?.[1]?.method).toBe('GET');
    },
  );
  it.each([401, 403, 404, 500])(
    'does not automatically classify HTTP %i as recoverable',
    async (status) => {
      const fetcher = vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response(null, { status }));
      const failure = await loadAuthenticatedBootstrap(
        'https://owner.example.test',
        1,
        'fixture-access',
        1000,
        fetcher,
      ).catch((error: unknown) => error);
      expect(failure).toBeInstanceOf(Error);
      expect(failure).not.toBeInstanceOf(AuthenticatedBootstrapUnavailableError);
      expect(fetcher).toHaveBeenCalledOnce();
    },
  );
  it('classifies network failure but not a malformed successful owner response', async () => {
    await expect(
      loadAuthenticatedBootstrap(
        'https://owner.example.test',
        1,
        'fixture-access',
        1000,
        vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch')),
      ),
    ).rejects.toBeInstanceOf(AuthenticatedBootstrapUnavailableError);
    const failure = await loadAuthenticatedBootstrap(
      'https://owner.example.test',
      1,
      'fixture-access',
      1000,
      vi.fn<typeof fetch>().mockResolvedValue(new Response('{}', { status: 200 })),
    ).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(Error);
    expect(failure).not.toBeInstanceOf(AuthenticatedBootstrapUnavailableError);
  });
  it('bounds numeric and date cooldowns without retaining provider diagnostics', () => {
    expect(
      new AuthenticatedBootstrapUnavailableError('Unavailable', '900').retryAfterMs,
    ).toBe(300_000);
    expect(
      new AuthenticatedBootstrapUnavailableError('Unavailable', 'bad').retryAfterMs,
    ).toBe(30_000);
    expect(
      new AuthenticatedBootstrapUnavailableError(
        'Unavailable',
        new Date(60_000).toUTCString(),
        30_000,
      ).retryAfterMs,
    ).toBe(30_000);
  });
});

const document = {
  code: 'SUC_BOF_00014',
  data: {
    contractVersion: 1,
    clientContractVersion: 1,
    endpoints: {
      profile: 'https://profile.example.com',
      cms: 'https://cms.example.com',
    },
    uiComposition: {
      site: 'axisCmsSite',
      catalog: 'axisContentCatalog',
      defaultPublicPage: '/login',
      defaultAuthenticatedPage: '/dashboard',
      locale: 'en',
      channel: 'web',
      fallbackMode: 'STATIC_RECOVERY_SHELL',
    },
  },
};

const authenticatedData = {
  modules: {
    'nodics.wcms': [
      {
        moduleName: 'nodics.wcms',
        displayName: 'Content',
        canonicalIdentity: 'nodics.wcms',
        instanceId: 'runtime-0',
        clientCallable: false,
        moduleKind: 'group',
      },
    ],
    cms: [
      {
        moduleName: 'cms',
        displayName: 'Content Management',
        parentModule: 'nodics.wcms',
        canonicalIdentity: 'nodics.wcms/modules/cms',
        instanceId: 'runtime-1',
        environment: 'kickoffLocal',
        runtimeRole: { code: 'WCMS_STAGED', publication: 'STAGED' },
        clientCallable: true,
        endpoint: 'https://cms.example.com/nodics/cms',
        state: 'UP',
        moduleKind: 'capability',
      },
    ],
  },
  catalogue: {
    cms: {
      enabled: true,
      category: 'content',
      icon: 'content',
      requiredPermissions: ['cms.backoffice.view'],
      compatibility: { status: 'COMPATIBLE' },
      navigation: [
        {
          id: 'cms',
          label: 'Content',
          route: '/content',
          icon: 'cms',
          order: 200,
          labelKey: 'axis.navigation.content',
          group: {
            id: 'content',
            label: 'Content and Experience',
            labelKey: 'axis.group.content',
            order: 200,
          },
          perspectives: ['operations', 'content'],
          contexts: ['environment', 'tenant', 'site', 'catalog'],
          featureState: 'PREVIEW',
          badgeProvider: {
            moduleName: 'cms',
            operationId: 'cms.pending.count',
          },
          workbenchTarget: {
            moduleName: 'cms',
            schemaName: 'cmsPage',
          },
          workbenchPresentation: {
            defaultColumns: ['code', 'label', 'status'],
            hiddenFields: ['notes'],
            editableFields: ['code', 'label', 'status'],
            readonlyFields: ['created', 'updated'],
            forbiddenFields: ['secret'],
            fixedFilters: [
              {
                id: 'draft-pages',
                label: 'Draft pages only',
                field: 'status',
                value: 'DRAFT',
              },
            ],
          },
          detailPanels: [
            {
              id: 'slots',
              label: 'Slots',
              target: {
                moduleName: 'cms',
                schemaName: 'cmsSlot',
              },
              relation: {
                sourceField: 'code',
                targetField: 'pageCode',
                cardinality: 'MANY',
              },
            },
          ],
          eligibleServers: ['authoring', 'backup'],
          lifecycleActions: [
            {
              id: 'publish-page',
              eligibleServers: ['authoring'],
              label: 'Publish page',
              intent: 'APPROVE',
              permission: 'cms.publish',
              summary: 'Request publication through the owning CMS workflow.',
              operationRoute: '/content/pages/publish',
              httpMethod: 'POST',
              targetStatuses: ['DRAFT'],
              ownerModule: 'workflow',
              handlerAction: 'publishCmsPage',
              inputFields: [
                {
                  name: 'decision',
                  label: 'Decision',
                  type: 'HIDDEN',
                  required: true,
                  defaultValue: 'SUCCESS',
                },
                {
                  name: 'feedback',
                  label: 'Evidence',
                  type: 'MULTILINE',
                  required: true,
                  maximumLength: 2000,
                },
              ],
            },
            {
              id: 'validate-provider',
              label: 'Validate provider',
              intent: 'VALIDATE',
              permission: 'payment.backoffice.manage',
              summary: 'Validate a provider through its owning module.',
              operationRoute: '/providers/lifecycle',
              targetStatuses: ['ACTIVE'],
            },
            {
              id: 'request-checker',
              label: 'Request checker',
              intent: 'SUBMIT',
              permission: 'kyc.review.request-checker',
              operationRoute: '/reviews/actions/request-checker',
            },
            {
              id: 'execute-operation',
              label: 'Execute operation',
              intent: 'EXECUTE',
              permission: 'operations.execute',
              operationRoute: '/operations/execute',
            },
            {
              id: 'publish-release',
              label: 'Publish release',
              intent: 'PUBLISH',
              permission: 'cms.publish',
              operationRoute: '/content/releases/publish',
            },
            {
              id: 'repair-evaluation',
              label: 'Repair evaluation',
              intent: 'REPAIR',
              permission: 'promotion.evaluation.repair',
              operationRoute: '/promotions/evaluations/repair',
            },
            ...(['READ', 'WRITE', 'VERIFY', 'ARCHIVE'] as const).map((intent) => ({
              id: `${intent.toLowerCase()}-owner-action`,
              label: `${intent} owner action`,
              intent,
            })),
          ],
          help: {
            summary: 'Manage content pages and components.',
            documentationRoute:
              '/docs/capabilities/content-publishing/wcms-authoring-model',
            documentationFragment: 'pages',
          },
          requiredPermissions: ['cms.backoffice.view'],
        },
      ],
    },
  },
  availability: {
    cms: { state: 'UP' },
  },
  documentationSources: [
    {
      id: 'framework',
      label: 'Framework',
      type: 'CMS',
      route: '/docs/framework',
      order: 100,
      ownerModule: 'backoffice',
      connectionModule: 'cms',
      site: 'axisCmsSite',
      catalog: 'nodicsDocumentationContentCatalog',
      defaultPage: '/docs',
      packCode: 'nodicsDocumentation',
    },
  ],
  axisPolicy: {
    contractVersion: 0,
    screenLockEnabled: true,
    idleTimeoutSeconds: 900,
    recentNavigationLimit: 12,
    revision: 0,
    source: 'DEFAULT',
  },
  startupValidation: {
    state: 'READY',
    checkedAt: '2026-09-23T00:00:00.000Z',
    source: 'backoffice.operationalReadiness',
    summary: {
      total: 0,
      errors: 0,
      warnings: 0,
      info: 0,
      dismissible: 0,
      acknowledged: 0,
    },
    bootstrapChecks: {
      total: 0,
      ready: 0,
      missing: 0,
      needsAttention: 0,
      checks: [],
    },
    findings: [],
  },
  operationalReadiness: {
    contractVersion: 1,
    state: 'NEEDS_ATTENTION',
    checkedAt: '2026-09-23T00:00:00.000Z',
    source: 'backoffice.operationalReadiness',
    summary: { total: 2, blockers: 1, READY: 1, NOT_EXPOSED: 1 },
    sections: [
      {
        key: 'bootstrap',
        title: 'Bootstrap and admin access',
        businessStatus: 'READY',
        ownerModule: 'backoffice',
        source: 'BACKOFFICE_STARTUP_VALIDATION',
        route: '/dashboard',
        summary: { findingCount: 0 },
        blockers: [],
        nextAction: 'Startup validation is clear.',
      },
      {
        key: 'imports',
        title: 'Data import releases',
        businessStatus: 'NOT_EXPOSED',
        ownerModule: 'import',
        source: 'NIMPORT_RELEASE_READINESS',
        route: '/operations/imports-exports',
        summary: { exposed: false },
        blockers: [
          {
            blockerCode: 'IMPORTS_READINESS_NOT_EXPOSED',
            code: 'IMPORTS_READINESS_NOT_EXPOSED',
            severity: 'NEEDS_ATTENTION',
            ownerType: 'import',
            source: 'NIMPORT_RELEASE_READINESS',
            action: 'Open Data Releases',
            message:
              'Data import releases does not yet expose a canonical BackOffice readiness section.',
            disabledReason:
              'Data import releases does not yet expose a canonical BackOffice readiness section.',
            repair: {
              available: false,
              operation: 'import.exposeReadiness',
              action: 'EXPOSE_READINESS_CONTRACT',
              eligibility: 'NOT_AVAILABLE',
              label: 'Open Data Releases',
            },
            suggestedAction: 'Open Data Releases',
          },
        ],
        nextAction: 'Open Data Releases',
      },
    ],
  },
  tenantCode: 'default',
};

describe('Axis bootstrap clients', () => {
  it.each(['READY', 'NOT_READY', 'UNAVAILABLE'])(
    'retains owner-derived initialization admission %s',
    async (admission) => {
      const request = vi.fn<typeof fetch>().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: { ...authenticatedData, axisInitializationAdmission: admission },
          }),
          { status: 200 },
        ),
      );
      const result = await loadAuthenticatedBootstrap(
        'https://backoffice.example.com',
        1,
        'employee-access',
        10_000,
        request,
      );
      expect(result.axisInitializationAdmission).toBe(admission);
    },
  );

  it.each([['READY'], null, {}, 'UNKNOWN'])(
    'rejects malformed initialization admission %j',
    async (admission) => {
      const request = vi.fn<typeof fetch>().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: { ...authenticatedData, axisInitializationAdmission: admission },
          }),
          { status: 200 },
        ),
      );
      await expect(
        loadAuthenticatedBootstrap(
          'https://backoffice.example.com',
          1,
          'employee-access',
          10_000,
          request,
        ),
      ).rejects.toThrow('initialization admission is invalid');
    },
  );

  it('accepts only the low-disclosure compatible public contract', async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify(document), { status: 200 }));
    const result = await loadPublicBootstrap(
      'https://backoffice.example.com',
      1,
      10_000,
      request,
    );
    expect(result.endpoints.cms).toBe('https://cms.example.com');
    const [url, options] = request.mock.calls[0] ?? [];
    expect(url instanceof URL ? url.pathname : '').toBe(
      '/nodics/backoffice/v0/bootstrap/public',
    );
    expect(new Headers(options?.headers).get('Authorization')).toBeNull();
  });

  it('does not accept endpoints from a failed discovery or retry it', async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify({ ...document, acknowledged: false })),
      );
    await expect(
      loadPublicBootstrap('https://backoffice.example.com', 1, 10_000, request),
    ).rejects.toThrow('could not be confirmed');
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('rejects incompatible public contracts', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          ...document,
          data: { ...document.data, contractVersion: 0 },
        }),
        { status: 200 },
      ),
    );
    await expect(
      loadPublicBootstrap('https://backoffice.example.com', 1, 10_000, request),
    ).rejects.toThrow(/incompatible/i);
  });

  const projectGuide = {
    guide: 'project',
    projectId: 'kickoff',
    projectLabel: 'Kickoff',
    channelReferences: [
      { sourceId: 'circadocs', channelId: 'circa', channelLabel: 'Circa' },
    ],
  };

  function loadGuide(metadata: Record<string, unknown>) {
    const data = {
      ...authenticatedData,
      documentationSources: [
        { ...authenticatedData.documentationSources[0], ...metadata },
      ],
    };
    return loadAuthenticatedBootstrap(
      'https://backoffice.example.com',
      1,
      'employee-access',
      10_000,
      vi.fn<typeof fetch>().mockResolvedValue(Response.json({ data })),
    );
  }

  it('preserves explicit article paths across sibling route roots', async () => {
    const articleRoutes = ['/docs/modules/basics', '/docs/architecture/basics'];
    expect(
      (await loadGuide({ guide: 'framework', articleRoutes })).documentationSources[0]
        ?.articleRoutes,
    ).toEqual(articleRoutes);
  });

  it('retains owner-provided project and channel metadata on the authorized source', async () => {
    expect((await loadGuide(projectGuide)).documentationSources[0]).toMatchObject(
      projectGuide,
    );
  });

  it.each([
    { ...projectGuide, projectId: '' },
    { ...projectGuide, projectLabel: undefined },
    { ...projectGuide, channelReferences: {} },
    {
      ...projectGuide,
      channelReferences: [{ sourceId: 'circadocs', channelId: 'circa' }],
    },
    { guide: 'framework', channelReferences: [] },
    { ...projectGuide, guide: 'axis' },
    { guide: 'unknown' },
    { articleRoutes: ['/docs/../admin'] },
    { articleRoutes: ['/dashboard'] },
  ])('rejects inconsistent guide metadata', async (metadata) => {
    await expect(loadGuide(metadata)).rejects.toThrow(/documentation/);
  });

  it('uses the employee bearer only for the secured bootstrap', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            ...authenticatedData,
            applicationReadinessScheduling: {
              contractVersion: 1,
              concurrency: 2,
              priorityBurst: 3,
            },
          },
        }),
        { status: 200 },
      ),
    );
    const result = await loadAuthenticatedBootstrap(
      'https://backoffice.example.com',
      1,
      'employee-access',
      10_000,
      request,
    );
    const [, options] = request.mock.calls[0] ?? [];
    expect(new Headers(options?.headers).get('Authorization')).toBe(
      'Bearer employee-access',
    );
    expect(result.axisPolicy.idleTimeoutSeconds).toBe(900);
    expect(result.applicationReadinessScheduling).toEqual({
      contractVersion: 1,
      concurrency: 2,
      priorityBurst: 3,
    });
    expect(result.environments).toEqual(['kickoffLocal']);
    expect(result.tenantCode).toBe('default');
    expect(result.operationalReadiness?.state).toBe('NEEDS_ATTENTION');
    const importReadiness = result.operationalReadiness?.sections.find(
      (section) => section.key === 'imports',
    );
    expect(importReadiness?.blockers[0]?.suggestedAction).toBe('Open Data Releases');
    expect(result.moduleCatalog.cms).toEqual({
      moduleName: 'cms',
      displayName: 'Content Management',
      parentModule: 'nodics.wcms',
      canonicalIdentity: 'nodics.wcms/modules/cms',
      moduleKind: 'capability',
    });
    expect(result.moduleCatalog['nodics.wcms']).toEqual({
      moduleName: 'nodics.wcms',
      displayName: 'Content',
      canonicalIdentity: 'nodics.wcms',
      moduleKind: 'group',
    });
    expect(result.documentationSources).toEqual([
      expect.objectContaining({
        id: 'framework',
        type: 'CMS',
        site: 'axisCmsSite',
        packCode: 'nodicsDocumentation',
      }),
    ]);
    expect(result.moduleConnections.cms).toEqual([
      {
        moduleName: 'cms',
        instanceId: 'runtime-1',
        endpoint: 'https://cms.example.com/nodics/cms',
        environment: 'kickoffLocal',
        runtimeRole: { code: 'WCMS_STAGED', publication: 'STAGED' },
        state: 'UP',
      },
    ]);
    expect(selectModuleConnection(result, 'cms')?.endpoint).toBe(
      'https://cms.example.com/nodics/cms',
    );
    expect(
      selectModuleConnection(result, 'cms', { server: 'wcmsStagedServer' }),
    ).toBeUndefined();
    expect(
      selectModuleConnection(result, 'cms', { publicationRole: 'STAGED' })?.endpoint,
    ).toBe('https://cms.example.com/nodics/cms');
    expect(result.navigation).toEqual([
      expect.objectContaining({
        label: 'Content',
        moduleName: 'cms',
        icon: 'cms',
        availability: 'UP',
        labelKey: 'axis.navigation.content',
        group: {
          id: 'content',
          label: 'Content & Experience',
          labelKey: 'axis.group.content',
          order: 200,
        },
        perspectives: ['operations', 'content'],
        contexts: ['environment', 'tenant', 'site', 'catalog'],
        featureState: 'PREVIEW',
        badgeProvider: {
          moduleName: 'cms',
          operationId: 'cms.pending.count',
        },
        workbenchTarget: {
          moduleName: 'cms',
          schemaName: 'cmsPage',
        },
        workbenchPresentation: {
          defaultColumns: ['code', 'label', 'status'],
          hiddenFields: ['notes'],
          editableFields: ['code', 'label', 'status'],
          readonlyFields: ['created', 'updated'],
          forbiddenFields: ['secret'],
          fixedFilters: [
            {
              id: 'draft-pages',
              label: 'Draft pages only',
              field: 'status',
              value: 'DRAFT',
              order: 0,
            },
          ],
        },
        detailPanels: [
          {
            id: 'slots',
            label: 'Slots',
            order: 0,
            target: {
              moduleName: 'cms',
              schemaName: 'cmsSlot',
            },
            relation: {
              sourceField: 'code',
              targetField: 'pageCode',
              cardinality: 'MANY',
            },
          },
        ],
        lifecycleActions: [
          expect.objectContaining({
            id: 'publish-page',
            intent: 'APPROVE',
            operationRoute: '/content/pages/publish',
            ownerModule: 'workflow',
            handlerAction: 'publishCmsPage',
            httpMethod: 'POST',
          }),
          expect.objectContaining({
            id: 'validate-provider',
            intent: 'VALIDATE',
            operationRoute: '/providers/lifecycle',
          }),
          expect.objectContaining({
            id: 'request-checker',
            intent: 'SUBMIT',
          }),
          expect.objectContaining({
            id: 'execute-operation',
            intent: 'EXECUTE',
          }),
          expect.objectContaining({
            id: 'publish-release',
            intent: 'PUBLISH',
          }),
          expect.objectContaining({
            id: 'repair-evaluation',
            intent: 'REPAIR',
          }),
          expect.objectContaining({
            id: 'read-owner-action',
            intent: 'READ',
          }),
          expect.objectContaining({
            id: 'write-owner-action',
            intent: 'WRITE',
          }),
          expect.objectContaining({
            id: 'verify-owner-action',
            intent: 'VERIFY',
          }),
          expect.objectContaining({
            id: 'archive-owner-action',
            intent: 'ARCHIVE',
          }),
        ],
        help: {
          summary: 'Manage content pages and components.',
          documentationRoute:
            '/docs/capabilities/content-publishing/wcms-authoring-model',
          documentationFragment: 'pages',
        },
      }),
    ]);
    expect(result.navigation[0]?.eligibleServers).toEqual(['authoring', 'backup']);
    expect(result.navigation[0]?.lifecycleActions?.[0]?.eligibleServers).toEqual([
      'authoring',
    ]);
    expect(result.navigation[0]?.lifecycleActions?.[0]?.inputFields?.[1]).toMatchObject(
      {
        name: 'feedback',
        type: 'MULTILINE',
        required: true,
      },
    );
  });

  it('rejects unsafe direct-module connection settings', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            ...authenticatedData,
            modules: {
              cms: [
                {
                  moduleName: 'cms',
                  instanceId: 'unsafe',
                  environment: 'kickoffLocal',
                  clientCallable: true,
                  endpoint: 'https://user:secret@cms.example.com/nodics/cms',
                  state: 'UP',
                },
              ],
            },
          },
        }),
        { status: 200 },
      ),
    );
    await expect(
      loadAuthenticatedBootstrap(
        'https://backoffice.example.com',
        1,
        'employee-access',
        10_000,
        request,
      ),
    ).rejects.toThrow(/safe HTTP endpoint/);
  });

  it('accepts navigation that the authoritative bootstrap already permission-filtered', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            ...authenticatedData,
            catalogue: {
              cms: {
                ...authenticatedData.catalogue.cms,
                navigation: [
                  {
                    id: 'admin',
                    label: 'CMS administration',
                    route: '/content/admin',
                    requiredPermissions: ['cms.administration.manage'],
                  },
                ],
              },
            },
          },
        }),
        { status: 200 },
      ),
    );
    const result = await loadAuthenticatedBootstrap(
      'https://backoffice.example.com',
      1,
      'employee-access',
      10_000,
      request,
    );
    expect(result.navigation).toEqual([
      expect.objectContaining({
        id: 'admin',
        route: '/content/admin',
      }),
    ]);
  });

  it.each(['effective', 'catalogue'] as const)(
    'retains inert owner permission metadata for %s navigation round trips',
    async (kind) => {
      const item = {
        ...authenticatedData.catalogue.cms.navigation[0],
        moduleName: 'cms',
        availability: 'UP',
        requiredPermissions: ['cms.backoffice.view'],
      };
      const data =
        kind === 'effective'
          ? {
              ...authenticatedData,
              effectiveNavigationComposition: {
                contractVersion: 1,
                checksum: 'a'.repeat(64),
                lifecycleState: 'PUBLISHED',
                source: 'MODULE_DEFAULTS',
                generatedAt: '2026-11-05T00:00:00.000Z',
                navigation: [item],
              },
            }
          : {
              ...authenticatedData,
              catalogue: {
                cms: { ...authenticatedData.catalogue.cms, navigation: [item] },
              },
            };
      const request = vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response(JSON.stringify({ data }), { status: 200 }));
      const result = await loadAuthenticatedBootstrap(
        'https://backoffice.example.com',
        1,
        'employee-access',
        10_000,
        request,
      );
      expect(result.navigation[0]?.requiredPermissions).toEqual([
        'cms.backoffice.view',
      ]);
      const roundTrip: unknown = JSON.parse(JSON.stringify(result.navigation));
      expect(roundTrip).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ requiredPermissions: ['cms.backoffice.view'] }),
        ]),
      );
      expect(request).toHaveBeenCalledOnce();
    },
  );

  it('rejects malformed owner permissions in effective navigation', async () => {
    const data = {
      ...authenticatedData,
      effectiveNavigationComposition: {
        contractVersion: 1,
        checksum: 'a'.repeat(64),
        lifecycleState: 'PUBLISHED',
        source: 'MODULE_DEFAULTS',
        generatedAt: '2026-11-05T00:00:00.000Z',
        navigation: [
          {
            id: 'cms',
            moduleName: 'cms',
            route: '/content',
            label: 'Content',
            availability: 'UP',
            requiredPermissions: ['cms.view', 42],
          },
        ],
      },
    };
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify({ data }), { status: 200 }));
    await expect(
      loadAuthenticatedBootstrap(
        'https://backoffice.example.com',
        1,
        'employee-access',
        10_000,
        request,
      ),
    ).rejects.toThrow();
    expect(request).toHaveBeenCalledOnce();
  });

  it('rejects unsafe schema-workbench navigation targets', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            ...authenticatedData,
            catalogue: {
              cms: {
                ...authenticatedData.catalogue.cms,
                navigation: [
                  {
                    id: 'admin',
                    label: 'CMS administration',
                    route: '/content/admin',
                    workbenchTarget: {
                      moduleName: 'cms',
                      schemaName: '../cmsPage',
                    },
                  },
                ],
              },
            },
          },
        }),
        { status: 200 },
      ),
    );
    await expect(
      loadAuthenticatedBootstrap(
        'https://backoffice.example.com',
        1,
        'employee-access',
        10_000,
        request,
      ),
    ).rejects.toThrow(/workbench target schema is unsafe/i);
  });

  it('preserves allowlisted documentation governance routes from navigation targets', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            ...authenticatedData,
            catalogue: {
              cms: {
                ...authenticatedData.catalogue.cms,
                navigation: [
                  {
                    id: 'documentation-governance-readiness',
                    label: 'Governance and Readiness',
                    route: '/docs/designer/governance',
                    workbenchTarget: {
                      moduleName: 'cms',
                      schemaName: 'cmsDocumentationPublicationState',
                      governanceService: 'DefaultCmsDocumentationGovernanceService',
                      authoringModelRoute: '/documentation/governance/model',
                      validationRoute: '/documentation/governance/validate',
                      renderProjectionRoute:
                        '/documentation/governance/render-projection',
                      searchRoute: '/documentation/governance/search',
                      publicationHandoffRoute:
                        '/documentation/governance/publication-handoff',
                      migrationPlanRoute: '/documentation/governance/migration-plan',
                    },
                  },
                ],
              },
            },
          },
        }),
        { status: 200 },
      ),
    );
    const result = await loadAuthenticatedBootstrap(
      'https://backoffice.example.com',
      1,
      'employee-access',
      10_000,
      request,
    );

    expect(result.navigation[0]?.workbenchTarget).toMatchObject({
      governanceService: 'DefaultCmsDocumentationGovernanceService',
      validationRoute: '/documentation/governance/validate',
      publicationHandoffRoute: '/documentation/governance/publication-handoff',
    });
  });

  it('rejects unsafe documentation governance routes inside navigation targets', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            ...authenticatedData,
            catalogue: {
              cms: {
                ...authenticatedData.catalogue.cms,
                navigation: [
                  {
                    id: 'documentation-governance-readiness',
                    label: 'Governance and Readiness',
                    route: '/docs/designer/governance',
                    workbenchTarget: {
                      moduleName: 'cms',
                      schemaName: 'cmsDocumentationPublicationState',
                      validationRoute: 'https://evil.example/validate',
                    },
                  },
                ],
              },
            },
          },
        }),
        { status: 200 },
      ),
    );

    await expect(
      loadAuthenticatedBootstrap(
        'https://backoffice.example.com',
        1,
        'employee-access',
        10_000,
        request,
      ),
    ).rejects.toThrow(/application-relative route/i);
  });

  it('rejects unsafe navigation help documentation targets', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            ...authenticatedData,
            catalogue: {
              cms: {
                ...authenticatedData.catalogue.cms,
                navigation: [
                  {
                    id: 'admin',
                    label: 'CMS administration',
                    route: '/content/admin',
                    help: {
                      summary: 'Unsafe help target.',
                      documentationRoute: 'https://evil.example/docs',
                    },
                  },
                ],
              },
            },
          },
        }),
        { status: 200 },
      ),
    );
    await expect(
      loadAuthenticatedBootstrap(
        'https://backoffice.example.com',
        1,
        'employee-access',
        10_000,
        request,
      ),
    ).rejects.toThrow(/application-relative route/i);
  });

  it('rejects orphaned and cyclic navigation even when backend validation is bypassed', async () => {
    for (const navigation of [
      [{ id: 'child', label: 'Child', route: '/child', parentId: 'missing' }],
      [
        { id: 'one', label: 'One', route: '/one', parentId: 'two' },
        { id: 'two', label: 'Two', route: '/two', parentId: 'one' },
      ],
    ]) {
      const request = vi.fn<typeof fetch>().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: {
              ...authenticatedData,
              catalogue: {
                cms: {
                  ...authenticatedData.catalogue.cms,
                  navigation,
                },
              },
            },
          }),
          { status: 200 },
        ),
      );
      await expect(
        loadAuthenticatedBootstrap(
          'https://backoffice.example.com',
          1,
          'employee-access',
          10_000,
          request,
        ),
      ).rejects.toThrow(/orphan|cycle/iu);
    }
  });

  it('accepts KYC pages beneath the backend-owned Compliance Management parent', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            ...authenticatedData,
            catalogue: {
              complianceCore: {
                ...authenticatedData.catalogue.cms,
                navigation: [
                  {
                    id: 'compliance-management',
                    label: 'Compliance Management',
                    route: '/compliance-management',
                  },
                ],
              },
              kycCore: {
                ...authenticatedData.catalogue.cms,
                navigation: [
                  {
                    id: 'kyc-cases',
                    label: 'KYC Cases',
                    route: '/compliance-management/kyc/cases',
                    parentId: 'compliance-management',
                    parentModuleName: 'complianceCore',
                  },
                ],
              },
            },
          },
        }),
        { status: 200 },
      ),
    );

    const bootstrap = await loadAuthenticatedBootstrap(
      'https://backoffice.example.com',
      1,
      'employee-access',
      10_000,
      request,
    );

    expect(bootstrap.navigation).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'kyc-cases',
          parentId: 'compliance-management',
          parentModuleName: 'complianceCore',
        }),
      ]),
    );
  });

  it('preserves operational readiness blocker business guidance from BackOffice', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            ...authenticatedData,
            operationalReadiness: {
              contractVersion: 1,
              state: 'NEEDS_ATTENTION',
              checkedAt: '2026-09-24T00:00:00.000Z',
              source: 'backoffice.operationalReadiness',
              summary: { blockers: 1 },
              sections: [
                {
                  key: 'documentation',
                  title: 'Documentation readiness',
                  businessStatus: 'NEEDS_ATTENTION',
                  ownerModule: 'documentation',
                  source: 'DOCUMENTATION_PUBLICATION_READINESS',
                  route: '/docs',
                  summary: { documentationSourceCount: 3 },
                  blockers: [
                    {
                      blockerCode: 'DOCS_NOT_INDEXED',
                      code: 'DOCS_NOT_INDEXED',
                      severity: 'NEEDS_ATTENTION',
                      ownerType: 'DOCUMENTATION',
                      source: 'DOCUMENTATION_PUBLICATION_READINESS',
                      action: 'Index documentation',
                      message: 'Documentation is staged but not indexed.',
                      disabledReason: 'Documentation is staged but not indexed.',
                      repair: {
                        available: true,
                        operation: 'documentation.indexing',
                        action: 'REFRESH_INDEX',
                      },
                      suggestedAction: 'Refresh documentation indexing.',
                      businessImpact:
                        'Axis Assistant cannot answer from approved documentation.',
                      recoveryHint:
                        'Open Documentation and run the governed index refresh.',
                    },
                  ],
                  nextAction: 'Refresh documentation indexing.',
                },
              ],
            },
          },
        }),
        { status: 200 },
      ),
    );

    const bootstrap = await loadAuthenticatedBootstrap(
      'https://backoffice.example.com',
      1,
      'employee-access',
      10_000,
      request,
    );

    expect(bootstrap.operationalReadiness?.sections[0]?.blockers[0]).toMatchObject({
      businessImpact: 'Axis Assistant cannot answer from approved documentation.',
      recoveryHint: 'Open Documentation and run the governed index refresh.',
    });
  });

  it('rejects unsafe or incompatible employee idle policies', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            ...authenticatedData,
            axisPolicy: {
              contractVersion: 0,
              screenLockEnabled: true,
              idleTimeoutSeconds: 30,
              recentNavigationLimit: 12,
              revision: 0,
              source: 'DEFAULT',
            },
          },
        }),
        { status: 200 },
      ),
    );
    await expect(
      loadAuthenticatedBootstrap(
        'https://backoffice.example.com',
        1,
        'employee-access',
        10_000,
        request,
      ),
    ).rejects.toThrow(/policy is incompatible/i);
  });

  it('rejects unsafe or incompatible recent navigation limits', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            ...authenticatedData,
            axisPolicy: {
              ...authenticatedData.axisPolicy,
              recentNavigationLimit: 25,
            },
          },
        }),
        { status: 200 },
      ),
    );
    await expect(
      loadAuthenticatedBootstrap(
        'https://backoffice.example.com',
        1,
        'employee-access',
        10_000,
        request,
      ),
    ).rejects.toThrow(/policy is incompatible/i);
  });
});

describe('native workspace contribution', () => {
  it.each([
    'publicationReadiness.message',
    'constructor.message',
    'publicationReadiness.__proto__',
  ])('bounds optional owner diagnostic path (%s)', (path) => {
    const workspace = {
      contractVersion: 1,
      renderer: 'axis.workspace.backend-operations',
      title: 'Owner',
      defaultTab: 'request',
      tabs: [
        {
          id: 'request',
          label: 'Request',
          sections: [
            {
              id: 'command',
              type: 'form',
              title: 'Owner',
              endpoint: { method: 'POST', path: '/nodics/media/v0/publications' },
              readSource: {
                endpoint: {
                  method: 'GET',
                  path: '/nodics/media/v0/library/{mediaCode}',
                },
                parameter: 'mediaCode',
                fields: { mediaCode: 'code' },
                commandId: 'request',
                unavailableMessage: 'Unavailable',
                unavailableMessagePath: path,
              },
              fields: [
                { name: 'mediaCode', label: 'Code', type: 'TEXT', required: true },
              ],
            },
          ],
        },
      ],
    };
    if (path === 'publicationReadiness.message')
      expect(parseBackendWorkspace(workspace)).toMatchObject(workspace);
    else expect(() => parseBackendWorkspace(workspace)).toThrow();
  });
  const native = {
    contractVersion: 1,
    renderer: 'axis.workspace.native',
    workspaceCode: 'waste.review',
    viewCode: 'ewaste.overview',
    title: 'Electronics',
  };
  it('preserves bounded owner-supplied keys without executable components', () => {
    expect(parseBackendWorkspace(native)).toMatchObject(native);
  });
  it('preserves custom owner roles and selects only their authorized connection', () => {
    const workspace = parseBackendWorkspace({
      ...native,
      ownerSelector: { runtimeRoleCode: 'CUSTOM_STAGED', publicationRole: 'STAGED' },
    });
    const connection = {
      moduleName: 'media',
      instanceId: 'custom',
      endpoint: 'https://staged.example/media',
      environment: 'LOCAL',
      state: 'UP',
      runtimeRole: { code: 'CUSTOM_STAGED', publication: 'STAGED' },
    };
    const bootstrap = {
      moduleConnections: {
        media: [
          {
            ...connection,
            instanceId: 'online',
            runtimeRole: { code: 'WCMS_ONLINE', publication: 'ONLINE' },
          },
          connection,
        ],
      },
    } as never;
    expect(selectModuleConnection(bootstrap, 'media', workspace.ownerSelector)).toEqual(
      connection,
    );
    expect(
      selectModuleConnection(bootstrap, 'media', { runtimeRoleCode: 'WCMS_STAGED' }),
    ).toBeUndefined();
    expect(
      selectModuleConnection(bootstrap, 'media', { instanceId: 'custom' }),
    ).toEqual(connection);
  });
  it.each([
    {},
    { server: 'staged' },
    { endpoint: 'https://evil.test' },
    { runtimeRoleCode: 'https://evil.test' },
    { publicationRole: 42 },
  ])('rejects unsupported workspace selectors %j', (ownerSelector) => {
    expect(() => parseBackendWorkspace({ ...native, ownerSelector })).toThrow();
  });
  it.each([
    { component: '../../code.js' },
    { viewCode: 'https://evil.example' },
    { workspaceCode: 'x'.repeat(129) },
    { script: 'alert(1)' },
    { contractVersion: 2 },
  ])('rejects invalid native metadata %j', (change) => {
    expect(() => parseBackendWorkspace({ ...native, ...change })).toThrow();
  });
});

it('parses operational report owner selectors and never selects an Online substitute', () => {
  const workspace = parseBackendWorkspace({
    contractVersion: 1,
    renderer: 'axis.workspace.native',
    workspaceCode: 'promotion.couponAcquisition',
    viewCode: 'reporting',
    title: 'Coupon Acquisition',
    ownerSelector: { runtimeRoleCode: 'COMMERCE', publicationRole: 'OPERATIONAL' },
  });
  const operational = {
    moduleName: 'promotion',
    instanceId: 'operational',
    endpoint: 'https://fixture.example/nodics/promotion',
    environment: 'fixture',
    state: 'UP' as const,
    runtimeRole: { code: 'COMMERCE', publication: 'OPERATIONAL' },
  };
  const online = {
    ...operational,
    instanceId: 'online',
    runtimeRole: { code: 'COMMERCE', publication: 'ONLINE' },
  };
  const bootstrap = {
    moduleConnections: { promotion: [online, operational] },
  } as unknown as import('../../src/bootstrap/publicBootstrap').AxisAuthenticatedBootstrap;
  expect(selectModuleConnection(bootstrap, 'promotion', workspace.ownerSelector)).toBe(
    operational,
  );
  expect(
    selectModuleConnection(
      { ...bootstrap, moduleConnections: { promotion: [online] } },
      'promotion',
      workspace.ownerSelector,
    ),
  ).toBeUndefined();
});

describe('optional operational diagnostic observation', () => {
  const base = 'https://backoffice.example.com';
  const observedData = {
    ...authenticatedData,
    modules: {
      ...authenticatedData.modules,
      backoffice: [
        {
          moduleName: 'backoffice',
          displayName: 'BackOffice',
          canonicalIdentity: 'nodics.platform/modules/backoffice',
          instanceId: 'platform-backoffice',
          environment: 'kickoffLocal',
          runtimeRole: { code: 'PLATFORM', publication: 'OPERATIONAL' },
          clientCallable: true,
          endpoint: 'https://backoffice.example.com/nodics/backoffice',
          state: 'UP',
          moduleKind: 'capability',
        },
      ],
    },
  };

  const requestFor = (data: unknown) =>
    vi.fn<typeof fetch>().mockResolvedValue(Response.json({ data }));
  it('requests lightweight admission without weakening non-ready admission or policy evidence', async () => {
    const request = requestFor({
      ...observedData,
      operationalReadiness: undefined,
      operationalReadinessObservation: { contractVersion: 1, mode: 'ON_DEMAND' },
      axisInitializationAdmission: 'NOT_READY',
    });
    const result = await loadAuthenticatedBootstrap(base, 1, 'employee', 1000, request);
    expect(
      new URL((request.mock.calls[0]?.[0] as URL).href).searchParams.get(
        'includeOperationalReadiness',
      ),
    ).toBe('false');
    expect(
      new URL((request.mock.calls[0]?.[0] as URL).href).searchParams.get('projection'),
    ).toBe('axis-client-v1');
    expect(result.axisInitializationAdmission).toBe('NOT_READY');
    expect(result.axisPolicy).toEqual(observedData.axisPolicy);
    expect(result.operationalReadiness).toBeUndefined();
    expect(result.operationalReadinessObservation).toEqual({
      contractVersion: 1,
      mode: 'ON_DEMAND',
    });
  });
  const inspectorPresentation = {
    openLabel: 'Inspect readiness',
    title: 'Operational readiness',
    description:
      'Compare the same owner-reported state while working in any workspace. This view does not grant permission to run an action.',
    refreshLabel: 'Refresh readiness',
    closeLabel: 'Close',
    loadingMessage: 'Checking readiness with the owning services…',
    errorMessage: 'Readiness could not be loaded. Refresh to try again.',
    checkedAtLabel: 'Checked at',
    receiptLabel: 'Evidence receipt',
    buildLabel: 'Running build',
    stateLabel: 'Status',
    nextActionLabel: 'Next action',
    historicalMessage:
      'Previous observations are historical evidence. Actions always recheck current owner permissions and prerequisites.',
  };
  it('retains only complete bounded owner inspector presentation', async () => {
    const result = await loadAuthenticatedBootstrap(
      base,
      1,
      'employee',
      1000,
      requestFor({
        ...observedData,
        operationalReadiness: undefined,
        operationalReadinessObservation: {
          contractVersion: 1,
          mode: 'ON_DEMAND',
          presentation: inspectorPresentation,
        },
      }),
    );
    expect(result.operationalReadinessObservation?.presentation).toEqual(
      inspectorPresentation,
    );
  });
  it.each([
    null,
    {},
    { contractVersion: 1, mode: 'ON_DEMAND', presentation: {} },
    {
      contractVersion: 1,
      mode: 'ON_DEMAND',
      presentation: { ...inspectorPresentation, title: '' },
    },
    {
      contractVersion: 1,
      mode: 'ON_DEMAND',
      presentation: { ...inspectorPresentation, title: 'x'.repeat(1025) },
    },
    {
      contractVersion: 1,
      mode: 'ON_DEMAND',
      presentation: { ...inspectorPresentation, unknown: 'not permitted' },
    },
    { contractVersion: 2, mode: 'ON_DEMAND' },
    { contractVersion: 1, mode: 'READY' },
    { contractVersion: 1, mode: 'ON_DEMAND', endpoint: '/untrusted' },
  ])('rejects invalid observation capability %j', async (capability) => {
    await expect(
      loadAuthenticatedBootstrap(
        base,
        1,
        'employee',
        1000,
        requestFor({
          ...observedData,
          operationalReadiness: undefined,
          operationalReadinessObservation: capability,
        }),
      ),
    ).rejects.toThrow(/operational readiness/);
  });
  it('binds current evidence to the observed state, time, owner and blocker count', async () => {
    const expected = await loadAuthenticatedBootstrap(
      base,
      1,
      'employee',
      1000,
      requestFor(observedData),
    );
    const report = observedData.operationalReadiness;
    const receipt = {
      state: report.state,
      checkedAt: report.checkedAt,
      blockerCount: 1,
      durable: true,
      evidenceCode: 'readinessSnapshot:639437ca-1909-43e2-a9be-2a90e079eb17',
      buildIdentity: { inputDigest: 'a'.repeat(64), environment: 'kickoffLocal' },
    };
    const read = (changes: Record<string, unknown>) =>
      loadOperationalReadiness(
        base,
        1,
        'employee',
        1000,
        expected,
        undefined,
        requestFor({
          ...observedData,
          operationalReadiness: {
            ...report,
            summary: { ...report.summary, latestSnapshot: { ...receipt, ...changes } },
          },
        }),
      );
    expect((await read({})).summary.latestSnapshot).toEqual(receipt);
    for (const changes of [
      { state: 'READY' },
      { checkedAt: 'later' },
      { blockerCount: 0 },
      { durable: false },
      { buildIdentity: { ...receipt.buildIdentity, environment: 'foreign' } },
      { evidenceCode: 'not-a-receipt' },
    ])
      await expect(read(changes)).rejects.toThrow(/readiness receipt/u);
  });
  it('requests the full existing owner report with no credential redirects or implicit retries', async () => {
    const expected = await loadAuthenticatedBootstrap(
      base,
      1,
      'employee',
      1000,
      requestFor(observedData),
    );
    const request = requestFor(observedData);
    const result = await loadOperationalReadiness(
      base,
      1,
      'employee',
      1000,
      expected,
      undefined,
      request,
    );
    expect(result.state).toBe('NEEDS_ATTENTION');
    expect(
      new URL((request.mock.calls[0]?.[0] as URL).href).searchParams.get(
        'includeOperationalReadiness',
      ),
    ).toBe('true');
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0]?.[1]).toMatchObject({
      method: 'GET',
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
    });
  });
  it('refuses a missing report or changed tenant/source instead of presenting stale authority', async () => {
    const expected = await loadAuthenticatedBootstrap(
      base,
      1,
      'employee',
      1000,
      requestFor(observedData),
    );
    await expect(
      loadOperationalReadiness(
        base,
        1,
        'employee',
        1000,
        expected,
        undefined,
        requestFor({ ...observedData, operationalReadiness: undefined }),
      ),
    ).rejects.toThrow(/unavailable/);
    await expect(
      loadOperationalReadiness(
        base,
        1,
        'employee',
        1000,
        { ...expected, tenantCode: 'other' },
        undefined,
        requestFor(observedData),
      ),
    ).rejects.toThrow(/source changed/);
    await expect(
      loadOperationalReadiness(
        base,
        1,
        'employee',
        1000,
        {
          ...expected,
          moduleConnections: {
            ...expected.moduleConnections,
            backoffice:
              expected.moduleConnections.backoffice?.map((connection) => ({
                ...connection,
                endpoint: 'https://changed.example/nodics/backoffice',
              })) ?? [],
          },
        },
        undefined,
        requestFor(observedData),
      ),
    ).rejects.toThrow(/source changed/);
  });
  it('links cancellation to the owner request and refuses a late successful response', async () => {
    const expected = await loadAuthenticatedBootstrap(
      base,
      1,
      'employee',
      1000,
      requestFor(observedData),
    );
    let complete!: (response: Response) => void;
    const request = vi.fn<typeof fetch>().mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    );
    const controller = new AbortController();
    const pending = loadOperationalReadiness(
      base,
      1,
      'employee',
      1000,
      expected,
      controller.signal,
      request,
    );
    const rejected = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    controller.abort();
    expect(request.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    complete(Response.json({ data: observedData }));
    await rejected;
  });
});

it.each(['defaultPublicPage', 'defaultAuthenticatedPage'])(
  'requires an application-relative public composition route in %s',
  (field) => {
    const uiComposition = { ...document.data.uiComposition, [field]: 'relative' };
    expect(() =>
      parsePublicBootstrap({ data: { ...document.data, uiComposition } }, 1),
    ).toThrow('application-relative route');
  },
);

describe('Profile public invited-registration observation', () => {
  it('admits only an explicitly advertised qualified entry', () => {
    const bootstrap = parsePublicBootstrap(
      {
        ...document,
        data: {
          ...document.data,
          featureAvailability: {
            profile: {
              contractVersion: 1,
              features: { invitedEmployeeRegistration: true },
            },
          },
        },
      },
      1,
    );
    expect(bootstrap).toHaveProperty('invitedEmployeeRegistrationAvailable', true);
  });
  it.each([
    undefined,
    {},
    { profile: { contractVersion: 1, features: {} } },
    {
      profile: { contractVersion: 1, features: { invitedEmployeeRegistration: false } },
    },
  ])('does not invent absent or disabled registration: %j', (featureAvailability) => {
    expect(
      parsePublicBootstrap(
        { ...document, data: { ...document.data, featureAvailability } },
        1,
      ),
    ).not.toHaveProperty('invitedEmployeeRegistrationAvailable');
  });
  it.each([
    { contractVersion: 2, features: { invitedEmployeeRegistration: true } },
    { contractVersion: 1, features: { invitedEmployeeRegistration: 'true' } },
    {
      contractVersion: 1,
      features: { invitedEmployeeRegistration: true },
      endpoint: '/execute',
    },
    { contractVersion: 1, features: [] },
  ])('rejects unsupported or malformed Profile observations: %j', (profile) => {
    expect(() =>
      parsePublicBootstrap(
        { ...document, data: { ...document.data, featureAvailability: { profile } } },
        1,
      ),
    ).toThrow();
  });
});

/** Recovery presentation is inert owner metadata; malformed guidance cannot be silently admitted. */
it('validates bounded session recovery guidance and accepts its absence from older policy snapshots', () => {
  const presentation = {
    lockedMessage: 'Saved checkpoints can return; other unsaved edits may be lost.',
    expiredMessage: 'Sign in and inspect submitted actions before retrying.',
  };
  const parsed = parseEmployeePolicy({
    ...authenticatedData.axisPolicy,
    sessionRecoveryPresentation: presentation,
  });
  expect(parsed.sessionRecoveryPresentation).toEqual(presentation);
  expect(Object.isFrozen(parsed.sessionRecoveryPresentation)).toBe(true);
  expect(
    parseEmployeePolicy(authenticatedData.axisPolicy).sessionRecoveryPresentation,
  ).toBeUndefined();
  for (const invalid of [
    null,
    {},
    { ...presentation, lockedMessage: ' ' },
    { ...presentation, expiredMessage: 'x'.repeat(1025) },
    { ...presentation, command: '/write' },
  ]) {
    expect(() =>
      parseEmployeePolicy({
        ...authenticatedData.axisPolicy,
        sessionRecoveryPresentation: invalid,
      }),
    ).toThrow();
  }
});

describe('Workbench navigation owner selection', () => {
  async function readSelector(ownerSelector: unknown) {
    const data = structuredClone(authenticatedData);
    Object.assign(data.catalogue.cms.navigation[0]!.workbenchPresentation, {
      ownerSelector,
    });
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify({ data }), { status: 200 }));
    return loadAuthenticatedBootstrap(
      'https://backoffice.example.com',
      1,
      'employee-access',
      10_000,
      request,
    );
  }
  it('retains a publication-only selector without inventing a physical server', async () => {
    const result = await readSelector({ publicationRole: 'OPERATIONAL' });
    expect(result.navigation[0]?.workbenchPresentation?.ownerSelector).toEqual({
      publicationRole: 'OPERATIONAL',
    });
  });
  it.each([
    {},
    { publicationRole: 'UNKNOWN' },
    { publicationRole: 'OPERATIONAL', server: 'commerceServer' },
    { publicationRole: 'OPERATIONAL', tenant: 'foreign' },
    { runtimeRoleCode: 'lower-case' },
  ])('rejects invalid navigation owner selector %j', async (selector) => {
    await expect(readSelector(selector)).rejects.toThrow();
  });
});

it('requires one live owner in the requested scope regardless of receiver names or order', () => {
  const first = {
    instanceId: 'one',
    moduleName: 'catalog',
    state: 'UP',
    environment: 'partner',
    server: 'author',
    runtimeRole: { publication: 'STAGED', code: 'EDITORIAL' },
  };
  const second = { ...first, instanceId: 'two', server: 'other', state: 'DEGRADED' };
  for (const catalog of [
    [first, second],
    [second, first],
  ]) {
    const bootstrap = { moduleConnections: { catalog } } as never;
    expect(
      selectModuleConnection(bootstrap, 'catalog', { publicationRole: 'STAGED' }),
    ).toBeUndefined();
    expect(selectModuleConnection(bootstrap, 'catalog', { server: 'author' })).toBe(
      first,
    );
    expect(
      selectModuleConnection(bootstrap, 'catalog', { server: 'unknown' }),
    ).toBeUndefined();
  }
});
