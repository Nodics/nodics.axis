#!/usr/bin/env node

/*
 * Nodics Axis live smoke verification.
 *
 * Copyright (c) 2026 Nodics All rights reserved.
 *
 * This software is governed by the Nodics Source-Available Commercial License.
 * You may use, copy, modify, deploy, or distribute it only as permitted by the
 * root LICENSE file or a separate written agreement with Nodics.
 */

const localTls = Boolean(
  process.env.NODICS_HTTPS_KEY_FILE && process.env.NODICS_HTTPS_CERT_FILE,
);
const axisUrl =
  process.env.AXIS_URL ||
  (localTls ? 'https://localhost:3100' : 'http://localhost:3100');
const platformUrl =
  process.env.AXIS_PLATFORM_URL ||
  (localTls ? 'https://localhost:4301' : 'http://127.0.0.1:4300');
const processUrl = process.env.AXIS_PROCESS_URL || 'http://127.0.0.1:4330';
const wasteUrl = process.env.AXIS_WASTE_URL || 'http://127.0.0.1:4370';
const locationUrl = process.env.AXIS_LOCATION_URL || 'http://127.0.0.1:4370';
const enterpriseCode = process.env.AXIS_ENTERPRISE || 'default';
const loginId = process.env.AXIS_LOGIN_ID || 'admin';
const password = process.env.AXIS_PASSWORD || 'adminPassword';
const browserOrigin = process.env.AXIS_BROWSER_ORIGIN || axisUrl;
const clientContractVersion = process.env.AXIS_CLIENT_CONTRACT_VERSION || '1';
const strictModules = process.env.AXIS_EXPECT_MODULES === '1';
const verifyDocumentationPacks = process.env.AXIS_EXPECT_DOCUMENTATION === '1';
const verifyCopilot = process.env.AXIS_EXPECT_COPILOT === '1';
const verifyWasteLocation = process.env.AXIS_EXPECT_WASTE_LOCATION === '1';
const runCronLifecycle = process.env.AXIS_CRON_LIFECYCLE === '1';
const runProcessLifecycle = process.env.AXIS_PROCESS_LIFECYCLE === '1';
const wcmsUrl = process.env.AXIS_WCMS_URL || 'http://127.0.0.1:4312';

const axisRoutes = [
  '/',
  '/content',
  '/content/designer',
  '/media',
  '/media/items',
  '/media/folders',
  '/process',
  '/process/definitions',
  '/process/tasks',
  '/process/triggers',
  '/process/designer',
  '/cron',
  '/system-integrations',
  '/registry',
  '/operations/imports-exports',
  '/localization',
  '/docs/framework/process',
  '/docs/framework/process/visual-designer',
  '/docs/swaggers',
  '/assistant',
];
if (verifyWasteLocation) {
  axisRoutes.push(
    '/waste/collection-centres',
    '/enterprises/NODICS_WASTE_MANAGEMENT_CO',
    '/enterprises/BEAH_RECYCLING_SERVICES',
  );
}
const requiredModules = ['nodics.foundation', 'nodics.platform', 'nodics.wcms'];
const optionalObservedModules = ['nodics.process'];
const documentationPacks = [
  'nodicsDocumentation',
  'axisDocumentation',
  ...(process.env.AXIS_EXPECT_DOCUMENTATION_PACKS || '')
    .split(',')
    .map((code) => code.trim())
    .filter(Boolean),
];

function endpoint(baseUrl, path) {
  return new URL(path, baseUrl).toString();
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });
  const text = await response.text();
  let body;
  try {
    body = text ? JSON.parse(text) : undefined;
  } catch {
    throw new Error(`${url} returned non-JSON response: ${text.slice(0, 160)}`);
  }
  if (!response.ok) {
    throw new Error(`${url} returned HTTP ${response.status}: ${text.slice(0, 240)}`);
  }
  return body;
}

async function requestJsonFromFirst(urls, options = {}) {
  const errors = [];
  for (const url of urls) {
    try {
      return await requestJson(url, options);
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  throw new Error(errors.join(' | '));
}

async function waitForProcessInstance(definitionCode, instanceCode, authorizedHeaders) {
  const deadline = Date.now() + 8_000;
  while (Date.now() < deadline) {
    const body = await requestJson(
      endpoint(
        processUrl,
        `/nodics/process/v0/instances?definitionCode=${encodeURIComponent(
          definitionCode,
        )}&limit=20`,
      ),
      { headers: authorizedHeaders },
    );
    const instances = resultPayload(body);
    const instance = Array.isArray(instances)
      ? instances.find((candidate) => candidate?.code === instanceCode)
      : undefined;
    if (instance) return instance;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Process instance ${instanceCode} was not created by Cron handoff`);
}

async function expectOk(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url} returned HTTP ${response.status}`);
  }
}

async function expectReady(baseUrl, label) {
  const body = await requestJson(endpoint(baseUrl, '/nodics/system/v0/health/ready'));
  const status = resultPayload(body);
  if (status?.status !== 'UP') {
    throw new Error(`${label} readiness returned ${String(status?.status)}`);
  }
  console.log(`PASS ${label} runtime ready`);
}

function resultPayload(body) {
  if (!body || typeof body !== 'object') return body;
  if ('result' in body) return body.result;
  if ('data' in body) return body.data;
  return body;
}

function listModules(body) {
  const result = resultPayload(body);
  if (Array.isArray(result)) return result;
  if (result && Array.isArray(result.items)) return result.items;
  if (result && Array.isArray(result.modules)) return result.modules;
  return [];
}

function listRecords(body) {
  const result = resultPayload(body);
  if (Array.isArray(result)) return result;
  if (Array.isArray(result?.records)) return result.records;
  if (Array.isArray(result?.items)) return result.items;
  if (Array.isArray(result?.data)) return result.data;
  return [];
}

function listNavigationItems(body) {
  const result = resultPayload(body);
  const navigation =
    result?.effectiveNavigationComposition?.navigation || result?.navigation || [];
  return Array.isArray(navigation) ? navigation : [];
}

function assertModule(modules, functionalModule, expected) {
  const module = modules.find(
    (candidate) => candidate.functionalModule === functionalModule,
  );
  if (!module) {
    throw new Error(`Expected ${functionalModule} in ${expected} module list`);
  }
  return module;
}

function containsForbiddenStorageAuthority(value, path = '$') {
  if (!value || typeof value !== 'object') return undefined;
  if (Array.isArray(value)) {
    for (const [index, item] of value.entries()) {
      const match = containsForbiddenStorageAuthority(
        item,
        `${path}[${String(index)}]`,
      );
      if (match) return match;
    }
    return undefined;
  }

  const forbiddenKeys = new Set([
    'basePath',
    'credentials',
    'credential',
    'fullPath',
    'privateKey',
    'secret',
    'secretAccessKey',
    'signedUrl',
    'storageKey',
  ]);
  for (const [key, item] of Object.entries(value)) {
    if (forbiddenKeys.has(key)) return `${path}.${key}`;
    const match = containsForbiddenStorageAuthority(item, `${path}.${key}`);
    if (match) return match;
  }
  return undefined;
}

/** Resolve the deployed project before sending a credential or running a lifecycle operation. */
async function deploymentProject() {
  const deployed = await requestJson(endpoint(axisUrl, '/axis-config.json'));
  const projectCode =
    typeof deployed?.projectCode === 'string' ? deployed.projectCode.trim() : '';
  if (
    !projectCode ||
    [process.env.AXIS_PROJECT_CODE, process.env.AXIS_PROJECT].some(
      (value) => value && value !== projectCode,
    )
  )
    throw new Error('Missing or conflicting Axis deployment project');
  return projectCode;
}

async function loadModuleRegistry(authorizedHeaders, projectCode) {
  const registeredBody = await requestJson(
    endpoint(
      platformUrl,
      `/nodics/backoffice/v0/runtime/modules/registrations?project=${encodeURIComponent(projectCode)}`,
    ),
    { headers: authorizedHeaders },
  );
  const availableBody = await requestJson(
    endpoint(
      platformUrl,
      `/nodics/backoffice/v0/runtime/modules/available?project=${encodeURIComponent(projectCode)}`,
    ),
    { headers: authorizedHeaders },
  );
  return {
    registeredModules: listModules(registeredBody),
    availableModules: listModules(availableBody),
  };
}

function assertFunctionalModuleRuntimeStates(modules) {
  const supportedStates = new Set(['ACTIVE', 'OFFLINE', 'DEGRADED', 'INCOMPATIBLE']);
  for (const module of modules) {
    if (!supportedStates.has(module.runtimeState)) {
      throw new Error(
        `${module.functionalModule} returned unsupported runtime state ${String(module.runtimeState)}`,
      );
    }
  }
}

function enterpriseRefCode(record, fieldName) {
  const value = record?.[fieldName];
  if (!value || typeof value !== 'object' || Array.isArray(value)) return '';
  return typeof value.code === 'string' ? value.code : '';
}

async function verifyDocumentationContentPacks(authorizedHeaders) {
  for (const packCode of new Set(documentationPacks)) {
    const body = await requestJson(
      endpoint(
        wcmsUrl,
        `/nodics/system/v0/content-packs/${encodeURIComponent(packCode)}`,
      ),
      { headers: authorizedHeaders },
    );
    const status = resultPayload(body);
    if (status?.state !== 'CURRENT') {
      throw new Error(
        `${packCode} documentation pack is ${String(status?.state)} instead of CURRENT`,
      );
    }
    console.log(
      `PASS documentation pack ${packCode} is CURRENT (${status.installedVersion})`,
    );
  }
}

async function verifyWasteLocationOperations(authorizedHeaders) {
  await expectReady(locationUrl, 'Location');
  await expectReady(wasteUrl, 'Waste');

  const bootstrapBody = await requestJson(
    endpoint(platformUrl, '/nodics/backoffice/v0/bootstrap'),
    { headers: authorizedHeaders },
  );
  const navigationItems = listNavigationItems(bootstrapBody);
  if (
    !navigationItems.some(
      (item) =>
        item?.id === 'waste-collection-centres' &&
        item?.route === '/waste/collection-centres' &&
        item?.availability === 'UP',
    )
  ) {
    throw new Error(
      'Authenticated bootstrap omitted active Waste collection-centres navigation',
    );
  }
  console.log('PASS Waste collection-centres navigation is discoverable in Axis');

  const centresBody = await requestJson(
    endpoint(wasteUrl, '/nodics/wasteApi/v0/waste/collection-centres/search'),
    {
      body: JSON.stringify({ filters: {}, pageNumber: 1, pageSize: 100 }),
      headers: authorizedHeaders,
      method: 'POST',
    },
  );
  const centres = listRecords(centresBody);
  const centresPayload = resultPayload(centresBody);
  if (centres.length < 14) {
    throw new Error(`Waste collection centres returned ${centres.length} records`);
  }
  const unavailableSources = Array.isArray(centresPayload?.unavailableSources)
    ? centresPayload.unavailableSources
    : [];
  if (unavailableSources.length > 0) {
    throw new Error(
      `Waste collection-centre API reported unavailable composed sources: ${unavailableSources.join(', ')}`,
    );
  }
  const uniqueLocationRefs = new Set(
    centres.map((record) => enterpriseRefCode(record, 'locationRef')).filter(Boolean),
  );
  if (Number(centresPayload?.sourceCounts?.locations || 0) < uniqueLocationRefs.size) {
    throw new Error(
      'Waste collection-centre API did not compose Location records for every centre',
    );
  }
  const first = centres.find(
    (record) =>
      enterpriseRefCode(record, 'operatorEnterpriseRef') ===
      'NODICS_WASTE_MANAGEMENT_CO',
  );
  if (!first)
    throw new Error('Waste collection centres omitted Nodics operator association');
  if (
    enterpriseRefCode(first, 'assetOwnerEnterpriseRef') !== 'BEAH_RECYCLING_SERVICES'
  ) {
    throw new Error(
      'Waste collection centre did not expose the asset-owner enterprise reference',
    );
  }
  if (first.coordinates !== undefined) {
    throw new Error('Waste collection centre exposed an unlabeled coordinate array');
  }
  if (
    typeof first.latitude !== 'number' ||
    typeof first.longitude !== 'number' ||
    first.location?.code !== enterpriseRefCode(first, 'locationRef')
  ) {
    throw new Error(
      'Waste collection centre did not expose map-ready Location coordinates',
    );
  }
  console.log(
    `PASS Waste collection-centre API exposes role-aware enterprises (${centres.length} records)`,
  );

  const enterpriseBody = await requestJson(
    endpoint(platformUrl, '/nodics/profile/v0/enterprises/search?limit=100'),
    { headers: authorizedHeaders },
  );
  const enterprises = listRecords(enterpriseBody);
  for (const expectedEnterprise of [
    'NODICS_WASTE_MANAGEMENT_CO',
    'BEAH_RECYCLING_SERVICES',
  ]) {
    if (!enterprises.some((record) => record?.code === expectedEnterprise)) {
      throw new Error(`Profile enterprise search omitted ${expectedEnterprise}`);
    }
  }
  console.log('PASS Profile enterprise references visible for Waste traversal');
}

async function verifyCopilotJourney(authorizedHeaders) {
  const copilotBasePath = '/nodics/copilotApi/v0';
  const anonymous = await fetch(
    endpoint(platformUrl, `${copilotBasePath}/conversations`),
    {
      body: JSON.stringify({ title: 'Unauthorized smoke' }),
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      method: 'POST',
    },
  );
  if (anonymous.status !== 401 && anonymous.status !== 403) {
    throw new Error(`Copilot anonymous request returned HTTP ${anonymous.status}`);
  }

  const createdBody = await requestJson(
    endpoint(platformUrl, `${copilotBasePath}/conversations`),
    {
      body: JSON.stringify({ title: 'Axis Ollama live smoke' }),
      headers: authorizedHeaders,
      method: 'POST',
    },
  );
  const conversation = resultPayload(createdBody)?.conversation;
  if (!conversation?.conversationCode)
    throw new Error('Copilot did not create a conversation');

  const turnBody = await requestJson(
    endpoint(
      platformUrl,
      `${copilotBasePath}/conversations/${encodeURIComponent(conversation.conversationCode)}/turns`,
    ),
    {
      body: JSON.stringify({
        message: 'What is Nodics and why does Axis exist?',
        idempotencyKey: `axis-smoke-${Date.now()}`,
      }),
      headers: authorizedHeaders,
      method: 'POST',
    },
  );
  const turnResult = resultPayload(turnBody);
  if (turnResult?.turn?.state !== 'COMPLETED')
    throw new Error(`Copilot turn ended in ${String(turnResult?.turn?.state)}`);
  if (!Array.isArray(turnResult.citations) || turnResult.citations.length === 0)
    throw new Error('Copilot turn returned no governed citations');
  const eventsBody = await requestJson(
    endpoint(
      platformUrl,
      `${copilotBasePath}/conversations/${encodeURIComponent(conversation.conversationCode)}/turns/${encodeURIComponent(turnResult.turn.turnCode)}/events`,
    ),
    { headers: authorizedHeaders },
  );
  const events = resultPayload(eventsBody)?.items;
  if (
    !Array.isArray(events) ||
    !events.some((event) => event.eventType === 'CITATIONS')
  )
    throw new Error('Copilot event replay omitted citations');
  if (
    !events.some(
      (event) =>
        event.eventType === 'TEXT_DELTA' && String(event.data?.text || '').trim(),
    )
  )
    throw new Error('Copilot event replay omitted the model response');
  console.log(
    `PASS Axis Copilot journey through local Ollama (${turnResult.citations.length} citations)`,
  );

  const knowledgeBody = await requestJson(
    endpoint(platformUrl, `${copilotBasePath}/knowledge/status`),
    { headers: authorizedHeaders },
  );
  const knowledge = resultPayload(knowledgeBody);
  if (
    !knowledge?.enabled ||
    !Array.isArray(knowledge.sources) ||
    !knowledge.sources.length
  ) {
    throw new Error('Copilot knowledge status did not expose indexed sources');
  }
  if (knowledge.sources.some((source) => source.state !== 'PROJECTED')) {
    throw new Error('Copilot knowledge status contains a source that is not projected');
  }
  console.log(
    `PASS Copilot governed knowledge status (${knowledge.sources.length} sources)`,
  );

  const countBody = await requestJson(
    endpoint(
      platformUrl,
      `${copilotBasePath}/conversations/${encodeURIComponent(conversation.conversationCode)}/turns`,
    ),
    {
      body: JSON.stringify({
        message: 'Give me the number of modules in Nodics.',
        idempotencyKey: `axis-registry-count-${Date.now()}`,
      }),
      headers: authorizedHeaders,
      method: 'POST',
    },
  );
  const countResult = resultPayload(countBody);
  if (!Number.isSafeInteger(countResult?.capabilityResult?.count)) {
    throw new Error('Copilot module count did not use the live registry capability');
  }
  if (countResult?.citations?.[0]?.navigationTarget !== '/registry') {
    throw new Error('Copilot module count omitted its governed registry navigation');
  }
  console.log(
    `PASS Copilot live module count (${countResult.capabilityResult.count} modules)`,
  );
}

async function verifyOpenApiContract(authorizedHeaders) {
  const body = await requestJson(
    endpoint(platformUrl, '/nodics/system/v0/contract/openapi'),
    { headers: authorizedHeaders },
  );
  const paths = body && typeof body === 'object' ? body.paths : undefined;
  if (!paths || typeof paths !== 'object' || Array.isArray(paths)) {
    throw new Error('OpenAPI contract did not expose a paths object');
  }
  const operations = [];
  for (const [path, pathItem] of Object.entries(paths)) {
    if (!pathItem || typeof pathItem !== 'object' || Array.isArray(pathItem)) {
      continue;
    }
    for (const [method, operation] of Object.entries(pathItem)) {
      if (
        !['get', 'post', 'put', 'patch', 'delete'].includes(method) ||
        !operation ||
        typeof operation !== 'object' ||
        Array.isArray(operation)
      ) {
        continue;
      }
      operations.push({ method, path, operation });
    }
  }
  if (operations.length === 0) {
    throw new Error('OpenAPI contract did not expose any HTTP operations');
  }
  const operationsWithNodicsMetadata = operations.filter(
    ({ operation }) =>
      operation['x-nodics'] &&
      typeof operation['x-nodics'] === 'object' &&
      typeof operation['x-nodics'].moduleName === 'string' &&
      operation['x-nodics'].moduleName.trim(),
  );
  if (operationsWithNodicsMetadata.length === 0) {
    throw new Error('OpenAPI contract did not expose Nodics module metadata');
  }
  const moduleNames = new Set(
    operationsWithNodicsMetadata.map(({ operation }) =>
      operation['x-nodics'].moduleName.trim(),
    ),
  );
  console.log(
    `PASS OpenAPI contract grouped by ${moduleNames.size} modules across ${operations.length} APIs`,
  );
}

async function verifyMediaOperations(authorizedHeaders) {
  const contextsBody = await requestJson(
    endpoint(wcmsUrl, '/nodics/media/v0/contexts'),
    { headers: authorizedHeaders },
  );
  const contextsPayload = resultPayload(contextsBody);
  const contexts = Array.isArray(contextsPayload)
    ? contextsPayload
    : Array.isArray(contextsPayload?.contexts)
      ? contextsPayload.contexts
      : [];
  if (contexts.length === 0) {
    throw new Error('Media source contexts did not return any governed contexts');
  }
  const contextsForbiddenKey = containsForbiddenStorageAuthority(contextsBody);
  if (contextsForbiddenKey) {
    throw new Error(
      `Media source contexts exposed raw storage authority at ${contextsForbiddenKey}`,
    );
  }
  console.log(`PASS media source contexts reachable (${contexts.length} contexts)`);

  const providerBody = await requestJson(
    endpoint(wcmsUrl, '/nodics/media/v0/storage/providers/summary'),
    { headers: authorizedHeaders },
  );
  const providerSummary = resultPayload(providerBody);
  const providers = Array.isArray(providerSummary?.providers)
    ? providerSummary.providers
    : [];
  if (providers.length === 0) {
    throw new Error('Media storage provider summary did not expose providers');
  }
  const providerForbiddenKey = containsForbiddenStorageAuthority(providerBody);
  if (providerForbiddenKey) {
    throw new Error(
      `Media storage provider summary exposed raw storage authority at ${providerForbiddenKey}`,
    );
  }
  for (const provider of providers) {
    if (provider?.secretsHidden !== true || provider?.rawPathsHidden !== true) {
      throw new Error(
        `Media provider ${String(
          provider?.providerCode ?? 'unknown',
        )} did not hide secrets and raw paths`,
      );
    }
    if (provider?.health?.pathExposed === true) {
      throw new Error(
        `Media provider ${String(provider?.providerCode ?? 'unknown')} exposes paths`,
      );
    }
  }
  console.log(
    `PASS media storage provider summary hides raw storage details (${providers.length} providers)`,
  );
}

async function verifyCronLifecycle(authorizedHeaders, projectCode) {
  const registry = await loadModuleRegistry(authorizedHeaders, projectCode);
  const processModule =
    registry.registeredModules.find(
      (module) => module.functionalModule === 'nodics.process',
    ) ||
    registry.availableModules.find(
      (module) => module.functionalModule === 'nodics.process',
    );
  if (!processModule) {
    throw new Error('nodics.process was not observed for cron verification');
  }
  if (
    processModule.registrationState !== 'REGISTERED' ||
    processModule.enabled !== true ||
    processModule.runtimeState !== 'ACTIVE'
  ) {
    throw new Error(
      'nodics.process is not registered, active, and enabled for cron verification',
    );
  }
  if (
    !Array.isArray(processModule.technicalModules) ||
    !processModule.technicalModules.includes('cronjob')
  ) {
    throw new Error('nodics.process did not expose cronjob as a technical module');
  }
  console.log('PASS cronjob observed under active nodics.process runtime');
}

async function verifyProcessOperations(authorizedHeaders) {
  const processChecks = [
    ['/nodics/process/v0/definitions', 'process definitions'],
    ['/nodics/process/v0/instances?limit=5', 'process instances'],
    ['/nodics/process/v0/tasks?limit=5', 'process tasks'],
    ['/nodics/process/v0/audit-events?limit=5', 'process audit events'],
  ];
  for (const [path, label] of processChecks) {
    const body = await requestJson(endpoint(processUrl, path), {
      headers: authorizedHeaders,
    });
    const payload = resultPayload(body);
    const records = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.data)
        ? payload.data
        : [];
    if (!Array.isArray(records)) {
      throw new Error(`${label} endpoint did not return a list contract`);
    }
    console.log(`PASS ${label} API reachable (${records.length} records)`);
  }
}

function sampleProcessGraph() {
  return {
    nodes: [
      { code: 'start', type: 'START', name: 'Start' },
      { code: 'businessReview', type: 'TASK', name: 'Business review' },
      { code: 'end', type: 'END', name: 'End' },
    ],
    transitions: [
      { code: 'start_to_review', source: 'start', target: 'businessReview' },
      { code: 'review_to_end', source: 'businessReview', target: 'end' },
    ],
  };
}

async function verifyProcessDefinitionLifecycle(authorizedHeaders) {
  const definitionCode = `axisSmokeProcess_${Date.now()}`;
  const createBody = await requestJson(
    endpoint(processUrl, '/nodics/process/v0/definitions'),
    {
      body: JSON.stringify({
        code: definitionCode,
        name: 'Axis smoke process',
        description:
          'Created by Axis live smoke to verify process definition lifecycle.',
        category: 'smoke',
        graph: sampleProcessGraph(),
      }),
      headers: authorizedHeaders,
      method: 'POST',
    },
  );
  const created = resultPayload(createBody);
  if (created?.code !== definitionCode || created?.status !== 'DRAFT') {
    throw new Error('Process lifecycle create did not return a draft definition');
  }
  console.log('PASS process lifecycle create draft');

  await requestJson(
    endpoint(
      processUrl,
      `/nodics/process/v0/definitions/${encodeURIComponent(definitionCode)}/draft`,
    ),
    {
      body: JSON.stringify({
        name: 'Axis smoke process updated',
        description: 'Updated by Axis live smoke before validation.',
        category: 'smoke',
      }),
      headers: authorizedHeaders,
      method: 'PATCH',
    },
  );
  console.log('PASS process lifecycle edit draft');

  const validationBody = await requestJson(
    endpoint(
      processUrl,
      `/nodics/process/v0/definitions/${encodeURIComponent(definitionCode)}/draft/validate`,
    ),
    { headers: authorizedHeaders, method: 'POST' },
  );
  const validation = resultPayload(validationBody);
  if (validation?.valid !== true) {
    throw new Error('Process lifecycle validation did not return valid=true');
  }
  console.log('PASS process lifecycle validate draft');

  const publishBody = await requestJson(
    endpoint(
      processUrl,
      `/nodics/process/v0/definitions/${encodeURIComponent(definitionCode)}/draft/publish`,
    ),
    { headers: authorizedHeaders, method: 'POST' },
  );
  const published = resultPayload(publishBody);
  if (published?.version !== 1 || !published?.checksum) {
    throw new Error('Process lifecycle publish did not create immutable version 1');
  }
  console.log('PASS process lifecycle publish version 1');

  const versionsBody = await requestJson(
    endpoint(
      processUrl,
      `/nodics/process/v0/definitions/${encodeURIComponent(definitionCode)}/versions`,
    ),
    { headers: authorizedHeaders },
  );
  const versions = resultPayload(versionsBody);
  if (!Array.isArray(versions) || versions.length !== 1 || versions[0].version !== 1) {
    throw new Error('Process lifecycle version history did not expose version 1');
  }
  console.log('PASS process lifecycle version history visible');

  const startBody = await requestJson(
    endpoint(processUrl, '/nodics/process/v0/instances'),
    {
      body: JSON.stringify({
        definitionCode,
        context: { source: 'axis-live-smoke' },
      }),
      headers: authorizedHeaders,
      method: 'POST',
    },
  );
  const started = resultPayload(startBody);
  const instance = started?.instance;
  const task = started?.task;
  if (!instance?.code || instance.status !== 'WAITING' || !task?.code) {
    throw new Error(
      'Process runtime start did not create waiting instance and first task',
    );
  }
  console.log('PASS process runtime start creates first task');

  await requestJson(
    endpoint(
      processUrl,
      `/nodics/process/v0/tasks/${encodeURIComponent(task.code)}/assign`,
    ),
    {
      body: JSON.stringify({ assignee: 'axisSmokeReviewQueue' }),
      headers: authorizedHeaders,
      method: 'POST',
    },
  );
  console.log('PASS process runtime assign task');

  await requestJson(
    endpoint(
      processUrl,
      `/nodics/process/v0/tasks/${encodeURIComponent(task.code)}/claim`,
    ),
    { headers: authorizedHeaders, method: 'POST' },
  );
  console.log('PASS process runtime claim task');

  await requestJson(
    endpoint(
      processUrl,
      `/nodics/process/v0/tasks/${encodeURIComponent(task.code)}/complete`,
    ),
    {
      body: JSON.stringify({ decision: { outcome: 'approved-by-smoke' } }),
      headers: authorizedHeaders,
      method: 'POST',
    },
  );
  console.log('PASS process runtime complete task');

  const detailBody = await requestJson(
    endpoint(
      processUrl,
      `/nodics/process/v0/instances/${encodeURIComponent(instance.code)}/detail`,
    ),
    { headers: authorizedHeaders },
  );
  const detail = resultPayload(detailBody);
  if (
    detail?.instance?.status !== 'COMPLETED' ||
    !Array.isArray(detail.tasks) ||
    !Array.isArray(detail.auditEvents) ||
    detail.auditEvents.length < 3
  ) {
    throw new Error(
      'Process runtime detail did not expose completed instance evidence',
    );
  }
  console.log('PASS process runtime detail and audit timeline');

  const triggersBody = await requestJson(
    endpoint(processUrl, '/nodics/process/v0/triggers?limit=5'),
    { headers: authorizedHeaders },
  );
  const triggers = resultPayload(triggersBody);
  if (!Array.isArray(triggers)) {
    throw new Error('Process trigger metadata did not return a list');
  }
  console.log('PASS process trigger metadata reachable');

  const triggerCode = `${definitionCode}_trigger`;
  const createTriggerBody = await requestJson(
    endpoint(processUrl, '/nodics/process/v0/triggers'),
    {
      body: JSON.stringify({
        code: triggerCode,
        definitionCode,
        triggerType: 'CRON',
        cronJobCode: `${definitionCode}_cronJob`,
        status: 'DRAFT',
        schedule: { expression: '0 1 * * *' },
      }),
      headers: authorizedHeaders,
      method: 'POST',
    },
  );
  const createdTrigger = resultPayload(createTriggerBody);
  if (createdTrigger?.code !== triggerCode || createdTrigger?.status !== 'DRAFT') {
    throw new Error('Process trigger create did not return draft trigger metadata');
  }
  console.log('PASS process trigger create');

  const updateTriggerBody = await requestJson(
    endpoint(
      processUrl,
      `/nodics/process/v0/triggers/${encodeURIComponent(triggerCode)}`,
    ),
    {
      body: JSON.stringify({
        status: 'ACTIVE',
        cronJobCode: `${definitionCode}_cronJob`,
        schedule: { expression: '0 2 * * *' },
      }),
      headers: authorizedHeaders,
      method: 'PATCH',
    },
  );
  const updatedTrigger = resultPayload(updateTriggerBody);
  if (updatedTrigger?.status !== 'ACTIVE') {
    throw new Error('Process trigger update did not activate trigger metadata');
  }
  console.log('PASS process trigger update');

  const executeTriggerBody = await requestJson(
    endpoint(
      processUrl,
      `/nodics/process/v0/triggers/${encodeURIComponent(triggerCode)}/execute`,
    ),
    {
      body: JSON.stringify({
        correlationId: `${definitionCode}-smoke-trigger`,
        instanceCode: `${definitionCode}-triggered-smoke`,
      }),
      headers: authorizedHeaders,
      method: 'POST',
    },
  );
  const executedTrigger = resultPayload(executeTriggerBody);
  if (
    executedTrigger?.correlationId !== `${definitionCode}-smoke-trigger` ||
    executedTrigger?.execution?.instance?.code !== `${definitionCode}-triggered-smoke`
  ) {
    throw new Error('Process trigger execute did not start a governed instance');
  }
  console.log('PASS process trigger execute starts instance');

  const cronJobCode = `${definitionCode}_cronJob`;
  const cronInstanceCode = `${definitionCode}-cron-triggered-smoke`;
  await requestJson(endpoint(processUrl, '/nodics/cronjob/v0/cronjob'), {
    body: JSON.stringify({
      code: cronJobCode,
      active: true,
      name: 'Axis smoke Process trigger Cron job',
      description:
        'Created by Axis live smoke to verify Cron-to-Process trigger handoff.',
      runOnNode: 'node0',
      runOnInit: false,
      trigger: { expression: '* * * * * *' },
      start: new Date(Date.now() - 1000).toISOString(),
      priority: 0,
      jobDetail: {
        processTrigger: {
          triggerCode,
          instanceCode: cronInstanceCode,
          context: { source: 'axis-live-smoke-cron' },
        },
      },
    }),
    headers: authorizedHeaders,
    method: 'PUT',
  });
  await requestJsonFromFirst(
    [
      endpoint(
        processUrl,
        `/nodics/cronjob/job/run/${encodeURIComponent(cronJobCode)}`,
      ),
      endpoint(
        processUrl,
        `/nodics/cronjob/v0/job/run/${encodeURIComponent(cronJobCode)}`,
      ),
    ],
    { headers: authorizedHeaders, method: 'POST' },
  );
  await waitForProcessInstance(definitionCode, cronInstanceCode, authorizedHeaders);
  console.log('PASS cron job processTrigger handoff starts Process instance');

  await requestJsonFromFirst(
    [
      endpoint(
        processUrl,
        `/nodics/cronjob/job/stop/${encodeURIComponent(cronJobCode)}`,
      ),
      endpoint(
        processUrl,
        `/nodics/cronjob/v0/job/stop/${encodeURIComponent(cronJobCode)}`,
      ),
    ],
    { headers: authorizedHeaders, method: 'POST' },
  );
  console.log('PASS cron job stopped before Process trigger archive');

  const archiveTriggerBody = await requestJson(
    endpoint(
      processUrl,
      `/nodics/process/v0/triggers/${encodeURIComponent(triggerCode)}/archive`,
    ),
    { headers: authorizedHeaders, method: 'POST' },
  );
  const archivedTrigger = resultPayload(archiveTriggerBody);
  if (archivedTrigger?.status !== 'ARCHIVED') {
    throw new Error('Process trigger archive did not return archived metadata');
  }
  console.log('PASS process trigger archive');

  const preparedBody = await requestJson(
    endpoint(
      processUrl,
      `/nodics/process/v0/definitions/${encodeURIComponent(definitionCode)}/draft/prepare`,
    ),
    { headers: authorizedHeaders, method: 'POST' },
  );
  const prepared = resultPayload(preparedBody);
  if (prepared?.status !== 'DRAFT' || prepared?.currentVersion !== 1) {
    throw new Error('Process lifecycle prepare next draft did not keep version 1');
  }
  console.log('PASS process lifecycle prepare next draft');
}

async function main() {
  console.log('Axis live smoke started');
  console.log(`Axis: ${axisUrl}`);
  console.log(`Platform: ${platformUrl}`);
  console.log(`Process: ${processUrl}`);
  console.log(`Waste: ${wasteUrl}`);
  if (verifyWasteLocation) console.log(`Location: ${locationUrl}`);

  if (
    verifyDocumentationPacks &&
    documentationPacks.some((code) => !/^[A-Za-z][A-Za-z0-9_.-]*$/.test(code))
  )
    throw new Error('Invalid documentation pack selection');
  const projectCode = await deploymentProject();
  for (const route of axisRoutes) {
    await expectOk(endpoint(axisUrl, route));
    console.log(`PASS Axis route ${route}`);
  }

  await requestJson(endpoint(platformUrl, '/nodics/backoffice/v0/bootstrap/public'), {
    headers: {
      'x-enterprise-code': enterpriseCode,
      'x-nodics-client-contract-version': clientContractVersion,
    },
  });
  console.log('PASS BackOffice public bootstrap');

  const authBody = await requestJson(
    endpoint(platformUrl, '/nodics/profile/v0/employee/browser/authenticate'),
    {
      body: JSON.stringify({ loginId, password }),
      headers: { Origin: browserOrigin, 'x-enterprise-code': enterpriseCode },
      method: 'POST',
    },
  );
  const authToken = resultPayload(authBody)?.authToken;
  if (!authToken) {
    throw new Error('Login did not return result.authToken');
  }
  console.log(`PASS authenticated login for ${loginId}`);

  const authorizedHeaders = {
    Authorization: `Bearer ${authToken}`,
    'x-enterprise-code': enterpriseCode,
  };
  const { registeredModules, availableModules } = await loadModuleRegistry(
    authorizedHeaders,
    projectCode,
  );
  assertFunctionalModuleRuntimeStates([...registeredModules, ...availableModules]);
  console.log(
    `PASS module registry reachable (${registeredModules.length} registered, ${availableModules.length} available)`,
  );
  console.log('PASS module registry runtime states satisfy the Axis contract');

  if (strictModules) {
    for (const functionalModule of requiredModules) {
      const module = assertModule(registeredModules, functionalModule, 'registered');
      if (module.registrationState !== 'REGISTERED' || module.enabled !== true) {
        throw new Error(`${functionalModule} is not registered and enabled`);
      }
    }
    console.log(`PASS required modules registered: ${requiredModules.join(', ')}`);

    const observedNames = new Set([
      ...registeredModules.map((module) => module.functionalModule),
      ...availableModules.map((module) => module.functionalModule),
    ]);
    for (const functionalModule of optionalObservedModules) {
      if (!observedNames.has(functionalModule)) {
        throw new Error(
          `${functionalModule} was not observed in registered or available modules`,
        );
      }
    }
    console.log(
      `PASS optional runtime modules observed: ${optionalObservedModules.join(', ')}`,
    );
  } else {
    console.log(
      'PASS strict module assertions skipped; set AXIS_EXPECT_MODULES=1 to enable',
    );
  }

  if (verifyWasteLocation) {
    await verifyWasteLocationOperations(authorizedHeaders);
  } else {
    console.log(
      'PASS Waste/Location live journey skipped; set AXIS_EXPECT_WASTE_LOCATION=1 to enable',
    );
  }

  if (verifyDocumentationPacks) {
    await verifyDocumentationContentPacks(authorizedHeaders);
  } else {
    console.log(
      'PASS documentation pack assertions skipped; set AXIS_EXPECT_DOCUMENTATION=1 to enable',
    );
  }

  await verifyOpenApiContract(authorizedHeaders);
  if (verifyCopilot) await verifyCopilotJourney(authorizedHeaders);
  else
    console.log(
      'PASS Copilot live journey skipped; set AXIS_EXPECT_COPILOT=1 to enable',
    );
  await verifyMediaOperations(authorizedHeaders);
  await verifyProcessOperations(authorizedHeaders);

  if (runProcessLifecycle) {
    await verifyProcessDefinitionLifecycle(authorizedHeaders);
  } else {
    console.log(
      'PASS process lifecycle mutation skipped; set AXIS_PROCESS_LIFECYCLE=1 to enable',
    );
  }

  if (runCronLifecycle) {
    await verifyCronLifecycle(authorizedHeaders, projectCode);
  } else {
    console.log(
      'PASS cron lifecycle mutation skipped; set AXIS_CRON_LIFECYCLE=1 to enable',
    );
  }

  console.log('Axis live smoke completed successfully');
}

main().catch((error) => {
  console.error(`FAIL ${error.message}`);
  process.exitCode = 1;
});
