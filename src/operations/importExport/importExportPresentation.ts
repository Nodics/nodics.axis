import type { AxisLocalizationState } from '../../localization/localizationContracts';
import type {
  DataRelease,
  DataReleaseStatus,
  DataReleaseType,
  ImportRunSummary,
  InitializationProfile,
} from './api/dataReleaseContracts';
import { sourceAwareCatalogueKey } from './api/dataCatalogueSources';

export interface DataReleaseTypeCopy {
  readonly label: string;
  readonly help: string;
  readonly warning: string;
}

export type ImportExportArea =
  | DataReleaseType
  | 'guided'
  | 'file-imports'
  | 'exports'
  | 'history';

export type HistoryFilter = 'all' | 'imports' | 'exports';

export const typeCopy: Readonly<Record<DataReleaseType, DataReleaseTypeCopy>> = {
  init: {
    label: 'Initialization data',
    help: 'Bootstrap identities and reference records used by selected capabilities.',
    warning:
      'Initialization data is security-sensitive. Validate it before installation.',
  },
  core: {
    label: 'Core data',
    help: 'Governed baseline business and configuration records contributed by active modules.',
    warning:
      'Review the owner plan when a selected capability needs these records or an update.',
  },
  sample: {
    label: 'Sample data',
    help: 'Optional demonstration records intended for permitted non-production environments.',
    warning: 'Never use sample data as production business data.',
  },
};

export const releaseTypes: readonly DataReleaseType[] = ['init', 'core', 'sample'];

export const importExportAreas: readonly ImportExportArea[] = [
  'guided',
  ...releaseTypes,
  'file-imports',
  'exports',
  'history',
];

export const areaCopy: Readonly<
  Record<
    Exclude<ImportExportArea, DataReleaseType>,
    {
      readonly label: string;
      readonly eyebrow: string;
      readonly title: string;
      readonly help: string;
    }
  >
> = {
  guided: {
    label: 'Guided setup',
    eyebrow: 'Governed initialization',
    title: 'Guided setup',
    help: 'Validate and install a backend-owned deterministic initialization profile.',
  },
  'file-imports': {
    label: 'File imports',
    eyebrow: 'External data intake',
    title: 'File import workspace',
    help: 'Upload governed files after selecting the backend-owned target model and validating the media-backed import.',
  },
  exports: {
    label: 'Exports',
    eyebrow: 'Governed outbound data',
    title: 'Export workspace',
    help: 'Prepare future export execution without introducing a browser-owned data authority.',
  },
  history: {
    label: 'History',
    eyebrow: 'Audit projection',
    title: 'Import and export history',
    help: 'Review secured backend run history. Axis keeps no browser-side audit log.',
  },
};

/** Canonical owner identity for API request and response correlation, scoped to one captured runtime. */
export function ownerReleaseKey(release: DataRelease): string {
  return (
    release.releaseCode ??
    `${release.dataType}:${release.moduleName}:${release.version}:${release.checksum}`
  );
}

/** Presentation/selection identity includes actual read provenance when observations are aggregated. */
export function releaseKey(release: DataRelease): string {
  return sourceAwareCatalogueKey(release, ownerReleaseKey(release));
}

/** Profile codes are runtime-local; declared destination metadata never chooses the API. */
export function initializationProfileKey(profile: InitializationProfile): string {
  return sourceAwareCatalogueKey(
    profile,
    `${profile.destinationRole ?? 'DEFAULT'}:${profile.profileCode}`,
  );
}

/** An owner summary cannot certify a missing, blocked or still-pending release. */
export function initializationProfileCurrent(profile: InitializationProfile): boolean {
  const releases = profile.steps.flatMap((step) => step.releases);
  return (
    profile.status === 'CURRENT' &&
    !profile.blocked &&
    releases.length > 0 &&
    releases.every(
      (release) =>
        release.status === 'CURRENT' &&
        (!release.installedVersion || release.installedVersion === release.version),
    )
  );
}

/** Match the reviewed owner plan across the command and its independent readback. */
export function sameInitializationPlan(
  expected: InitializationProfile,
  observed: InitializationProfile,
): boolean {
  return (
    initializationProfileKey(expected) === initializationProfileKey(observed) &&
    expected.steps.length === observed.steps.length &&
    expected.steps.every((step, index) => {
      const current = observed.steps[index];
      if (
        !current ||
        step.order !== current.order ||
        step.dataType !== current.dataType ||
        current.releases.length !== step.releases.length
      )
        return false;
      const members = new Map(
        current.releases.map((release) => [ownerReleaseKey(release), release]),
      );
      if (members.size !== step.releases.length) return false;
      return step.releases.every((release) => {
        const key = ownerReleaseKey(release);
        const match = members.get(key);
        members.delete(key);
        return (
          !!match &&
          release.moduleName === match.moduleName &&
          release.canonicalIdentity === match.canonicalIdentity &&
          release.destinationRole === match.destinationRole &&
          release.dataType === step.dataType &&
          match.dataType === step.dataType &&
          release.version === match.version &&
          release.checksum === match.checksum
        );
      });
    })
  );
}

/** Order modules by their declared loading index. */
export function compareModuleIndex(
  left: string | undefined,
  right: string | undefined,
): number {
  if (!left && !right) return 0;
  if (!left) return 1;
  if (!right) return -1;
  const leftParts = left.split('.').map((value) => Number(value) || 0);
  const rightParts = right.split('.').map((value) => Number(value) || 0);
  const length = Math.max(leftParts.length, rightParts.length);
  for (let index = 0; index < length; index += 1) {
    const difference = (leftParts[index] ?? 0) - (rightParts[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return left.localeCompare(right);
}

/** Order release choices for display in the workbench. */
export function compareDataReleases(left: DataRelease, right: DataRelease): number {
  const byModuleIndex = compareModuleIndex(left.moduleIndex, right.moduleIndex);
  if (byModuleIndex !== 0) return byModuleIndex;
  const byDisplayName = left.displayName.localeCompare(right.displayName);
  if (byDisplayName !== 0) return byDisplayName;
  return releaseKey(left).localeCompare(releaseKey(right));
}

/** Recognize release states eligible for installation. */
export function isInstallableStatus(status: DataReleaseStatus): boolean {
  return (
    status === 'NOT_INSTALLED' || status === 'UPDATE_AVAILABLE' || status === 'FAILED'
  );
}

/** Explain why the selected release cannot currently be submitted. */
export function releaseDisabledReason(release: DataRelease): string | undefined {
  if (release.status === 'RUNNING') return 'Import is already running';
  if (release.status === 'CURRENT') return 'Already current';
  if (release.status === 'INVALID_RELEASE')
    return (
      release.invalidReason ??
      'Release manifest is invalid; repair it before installing'
    );
  if (release.status === 'DOWNGRADE_AVAILABLE')
    return 'Downgrade is not allowed from Axis';
  return undefined;
}

/** Identify a successful operation whose selected releases are already current. */
export function operationSucceededWithCurrentOnly(
  mode: 'validate' | 'install' | undefined,
  releases: readonly DataRelease[] | undefined,
): boolean {
  return (
    mode === 'validate' &&
    Boolean(releases?.length) &&
    releases!.every((release) => release.status === 'CURRENT')
  );
}

/** Combine receipt fields for filtering history locally. */
export function historySearchText(run: ImportRunSummary): string {
  return [
    run.runId,
    run.status,
    run.dataType,
    run.requestedBy,
    run.createdAt,
    ...run.modules,
    ...(run.failures ?? []).flatMap((failure) => [
      failure.fileName,
      failure.recordKey,
      failure.schemaName,
      failure.operation,
      failure.error?.code,
      failure.error?.message,
    ]),
    ...(run.validationErrors ?? []).flatMap((failure) => [
      failure.fileName,
      failure.recordKey,
      failure.schemaName,
      failure.operation,
      failure.error?.code,
      failure.error?.message,
    ]),
  ]
    .filter((value): value is string => Boolean(value))
    .join(' ')
    .toLowerCase();
}

/** Format the operation type for a history row. */
export function formatRunType(
  dataType: string | undefined,
  format: AxisLocalizationState['format'],
): string {
  const normalized = dataType?.trim().toLowerCase();
  if (normalized === 'init')
    return format('axis.import-history.type.init', 'Initialization data');
  if (normalized === 'core')
    return format('axis.import-history.type.core', 'Core data');
  if (normalized === 'sample')
    return format('axis.import-history.type.sample', 'Sample data');
  if (normalized === 'local')
    return format('axis.import-history.type.local', 'Content pack import');
  if (normalized === 'export')
    return format('axis.import-history.type.export', 'Data export');
  return format('axis.import-history.type.import', 'Data import');
}

/** Convert an operation status into its display label. */
export function formatStatus(status: string): string {
  return status
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/(^|\s)\S/gu, (value) => value.toUpperCase());
}

/** Summarize the modules represented in the current selection. */
export function summarizeModules(modules: readonly string[]): string {
  if (modules.length === 0) return 'No module list recorded';
  const visibleModules = modules.slice(0, 6).join(', ');
  const remaining = modules.length - 6;
  return remaining > 0
    ? `${visibleModules}, and ${remaining.toString()} more`
    : visibleModules;
}
/** Delivers the exact file returned by the governed Media download. */
export function saveDataExportDownload(file: { blob: Blob; fileName: string }): void {
  const objectUrl = URL.createObjectURL(file.blob);
  const anchor = document.createElement('a');
  try {
    anchor.href = objectUrl;
    anchor.download = file.fileName;
    anchor.rel = 'noreferrer';
    document.body.append(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    URL.revokeObjectURL(objectUrl);
  }
}
