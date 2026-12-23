# Axis repository contract

- This repository is an independent frontend project, not a runtime or functional module.
- Do not import source, generated artifacts, or runtime assumptions from legacy repositories.
- Every rendered route and module-owned component must declare a canonical functional-module owner.
- Functional-module availability comes only from the Platform BackOffice catalogue API.
- Hidden or unavailable modules must not leave executable navigation or deep-link bypasses.
- Authentication tokens remain in memory or session storage; never persist them in local storage.
- Do not create an initialization endpoint in the client. Consume only a governed Platform contract.

## AI tool GitHub entry path

A user may start Axis work from Codex, Claude Code, GitHub Copilot, or another
repository-aware AI coding tool by providing the Axis GitHub repository URL. In
that path the user does not need to run `nodics.installer` first.

Read this file, the Axis README and the nearest feature guidance or tests
before source changes. Use this checkout's application commands for normal
work. Installer is optional for requested workspace operations. Axis
startup and backend startup have separate owners.

## AI operating role

Use one assessment of the user journey, owner, extension point, risks and
checks. Reuse the Framework daily change checklist when available. Keep
permissions, discovery, imports, CMS content and workflow with backend owners.
Check affected access, accessibility, responsive layout, typed React state,
refresh, deep links and recovery. Record unresolved trade-offs before changing
the affected behavior. No separate role reports are required.

## Product boundary

Axis is the reusable Back Office frontend for one Nodics-based customer project
deployment. It is a separate browser application and repository from the Nodics
backend.

- Keep authoritative business logic, persistence, authentication enforcement,
  authorization, workflow execution, pipelines, integrations, secrets, and
  tenant governance in backend-owned Nodics modules.
- Treat Nodics OpenAPI, bootstrap, registry, schema, permission, and runtime
  contracts as authoritative.
- Do not import source from legacy backend repositories.
- Do not create frontend proxies or registries that become alternate backend
  authorities.
- One Axis deployment administers exactly one customer project. Never add
  cross-project switching or endpoint federation.

## Frontend rules

- Follow the Framework BackOffice capability registry contract under
  `nodics.platform/modules/backoffice/llm/contracts/capability-registry-contract.md`.
  Use effective, permitted schema fields for routine forms and the owner's
  registered command for a business decision. Recheck deep links on refresh.
- Render CMS-delivered component properties for configurable business copy.
  Resolve translated labels by Localization key and domain errors by stable
  code and safe message. Only generic browser or transport fallback belongs
  here. Never parse English errors or maintain a parallel capability list.
- Follow [session recovery](src/app/README.md#source-owned-session-recovery-guidance)
  across workspaces.
- Backend-driven presentation remains declarative and non-executable. Accept
  only allowlisted renderer keys, versioned typed properties, safe content,
  permissions, and configuration. Reject arbitrary HTML, CSS, JavaScript,
  component imports, expressions, event handlers, or URLs used as renderer
  implementations.
- Functional navigation must come from the authenticated
  `backofficeCapabilities.navigation` contract. Axis may render validated
  groups, validated same-module and cross-module hierarchy, perspectives, localization keys, context
  requirements, feature states, ordering, semantic icons, and non-executable
  badge-provider references, but must not create a second menu authority.
- Init, core, and sample operations may invoke only secured backend import
  catalogue, preflight, type-specific execution, and history APIs. Axis must
  not inspect module data folders, discover releases, calculate installation
  state, sequence imports, connect to a database, or become a second import
  authority.
- Axis must not own backend-importable CMS or documentation data. Catalogs,
  Sites, pages, components, routes, renderer mappings, documentation markdown
  destined for database import, and generated content-pack manifests belong to
  backend modules or backend content repositories such as
  `nodics.platform/modules/axis`, `nodics.docs`, or customer documentation
  packages.
  Axis owns the executable React renderers that consume those backend contracts.
- Prefer configuration and customization before code changes. A change that can
  be expressed through backend-owned CMS data, capability metadata, typed
  renderer properties, theme tokens, or public `AXIS_*` configuration should not
  become hardcoded React behavior.
- Put code in the closest correct feature folder. Generic shell behavior belongs
  in shell/layout infrastructure, backend client calls belong in typed API
  clients, renderers belong with renderer registration, and route behavior must
  remain guarded by the owning module contract.
- Keep every significant function, component, and exported helper documented
  enough that a future developer or AI tool can understand ownership,
  customization, failure behavior, and test expectations without reading the
  entire application.
- Schema mutation responses must contain exactly one persisted record with its
  effective identity and, when managed, a usable revision. Never render update
  counts or acknowledgements as a record. Preserve the draft and surface an
  invalid response; the write may already have applied, so do not automatically
  retry or fabricate a record from submitted fields. Keep owning domain commands
  separate from generic CRUD and verify transport migration against backend
  runtime route, exposure and permission contracts.

## Documentation and verification

Design Axis for partial discovery. A developer or AI tool may read only this
file, the nearest feature source, its focused tests, and one linked guide.
Critical repository ownership, backend authority, renderer placement, security,
accessibility, responsive behavior, extension, and verification rules must
therefore be present in the nearest maintained files and enforced by tests where
possible.

Every significant implemented feature must document successful, unauthorized or
invalid, boundary/responsive, failure/recovery, and supported customization use
cases. Cover the frontend contributor and operator in this repository;
business-user, administrator, backend contract, and partner backend
customization guidance remains owned by Nodics and must be linked rather than
duplicated.

Every implemented Axis functionality must include a dedicated safe
customization path. Show the smallest project-owned component, renderer, typed
client, configuration, or presentation extension; identify the backend authority
and contract that remain unchanged; state what must not move into the browser or
be copied into a parallel registry; and name the focused tests that protect the
customization.

Every project and module keeps a concise README after detailed documentation
migrates. That README must identify purpose, ownership, major implemented
capabilities, supported setup and verification entry points, the safe extension
boundary, and links to canonical detailed documentation.

Native business workspaces use explicit, validated `backendWorkspace` keys from the authorized navigation item. Never infer their owner or renderer from a route prefix. Preserve each accelerator's publishing module when displaying cross-module navigation trees; do not create placeholder business links in Axis.

Backend workspace `ownerSelector` may constrain `runtimeRoleCode` and/or
`publicationRole` using inert role identifiers. Resolve only authorized catalogue
connections matching all supplied constraints; missing roles must not fall back
to another runtime. Owner paths carry their canonical API prefix; Axis must not
invent domain-specific prefixes. Public discovery retries only transient network,
timeout and HTTP 408/429/502/503/504 failures with sequential GET requests.
The runtime-configurable retry window defaults to five minutes, caps at ten
minutes, and uses backoff capped at ten seconds. Show a connecting state during
recovery, then manual recovery on exhaustion; reject invalid contracts and
permanent HTTP failures immediately. No startup mutation,
login, publication request or approval is automatically retried.
Use the shared `createAxisQueryClient` command policy. Offline commands must fail
before feature callbacks, never queue for reconnect. Do not override mutation
network/retry policy, add serialized mutation scopes, or restore persisted paused
mutations. Backend authorization and idempotency remain owner responsibilities.

Generic owner workspace row-navigation and fresh inspection contracts are
documented in [the app README](src/app/README.md).
Never execute a row's returned command path or infer a version from CMS.

- Consume inert backend `apiOperations` for capabilities/search/create/update/delete/delete-impact/bulk.
  Validate static relative paths, method/version and activation before credentials
  are attached. Use advertised operations once, with no 404/405 fallback; disabled
  declarations send no request. Absent optional metadata uses the standard canonical resource path; never retry
  an old route. Aggregate actions require a validated, active owning API.
  Never hardcode Product/Pricing selection or create a parallel operation registry.

- For Media, distinguish removing a link, retiring the object and physical
  cleanup. Use advertised owner actions and effective permissions. Never infer
  deletion rights from a record flag or offer generic Workbench deletion.

- Collection discovery uses `/schemas`; details use an advertised capability or
  `/schemas/:schema`. Never fallback to Workbench discovery after missing routes,
  denied requests or invalid metadata. Keep shared discovery callers and fixtures
  aligned, preserve exact connection identity and Staged authority, and deploy the
  backend contract before this client. No frontend schema registry is permitted.

Frontend startup is independent of backend health. Keep unavailable/retry UI and
frontend tests in this application. Backend API acceptance must never start or
test this frontend. Container deployment is owned by [docker/README.md](docker/README.md).

Normal authenticated bootstrap requests may omit only the optional operational
diagnostic aggregate through the owner-supported projection. Preserve every fresh
admission check. Observe the full report only in an explicitly opened Technical
view or visible CMS operational summary; loading/failed/source-replaced evidence
never becomes READY or repair authority. Follow `src/bootstrap/README.md`.

Applications dashboard observation reuses Setup's bounded readiness scheduler.
Setup status transport consumes BackOffice's versioned
`applicationReadinessScheduling` projection, with no frontend scheduling default.
Initial, poll and manual GETs share one queue; priority must yield to oldest work.
Keep queued/fetching evidence non-authoritative and cancel obsolete session work.
See `src/operations/setupAccelerators/README.md` for deployment and live gates.
Only active import/preparation/activation polls; stable and review-pending profiles
remain explicitly refreshable. Never restore unconditional catalogue-wide polling
or relax owner rate limits to accommodate documentation profile growth.

First-run publication recovery may render the existing authorized Process
workspace at `/initialize-axis/approval` only while a baseline workflow reference
exists, the employee is unlocked, and Process navigation is ACTIVE or PREVIEW
and available. DISABLED and HIDDEN entries never admit this route.
Keep normal business/registry routes gated by baseline readiness. This route
does not grant Process permissions, replay an approval automatically or introduce
another workflow owner; Process retains task, incident and retry authorization.

## Documentation placement

Keep frontend setup, implementation, renderer, customization and verification
guidance in the root README or the nearest existing source, package, test or
Docker README. Do not create a separate frontend `docs/` tree or standalone
product/workflow guides. Keep AGENTS files focused on agent instructions and
preserve code-level JSDoc and focused tests.

Detailed business journeys, administrator guides, backend configuration and
CMS-importable documentation belong to their backend documentation owners.
Link to that canonical content rather than copying it here. Before retiring or
moving guidance, preserve its technical detail and update all references;
historical test statements are not current acceptance evidence.

Coupon acquisition reporting uses the exact `COMMERCE/OPERATIONAL` registry owner
pair in the descriptor, route admission and transport. Published offer `ONLINE`
state does not change the runtime publication role. Preserve strict selection;
never add an ONLINE fallback or relabel runtime configuration for this workspace.

## Change and promotion checks

Apply the eight Nodics verification principles to human and AI changes.
Trace owners and consumers first. Change affected code, configuration readers,
fixtures, tests and docs together. Review dependency APIs, clean installation
and production advisories. Use this repository's workflow commands locally.
Install the nTooling pre-push check from a trusted Framework root with
`npm run release:check -- --install-hook --repository=/absolute/path/to/checkout`.
Fix failures at the owner. Never bypass a hook, suppress an audit, loosen a
permission or weaken a test. Check scheduled dependency reports where applicable.
Push development first. Only fast-forward master separately to the exact current
remote development commit after its GitHub push matrix succeeds. Record scope,
checks and gaps. Missing evidence blocks promotion.
