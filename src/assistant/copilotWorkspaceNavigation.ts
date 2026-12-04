/** @file Selects the existing authorized copilotApi native Workspace contribution. */
import type {
  AxisAuthenticatedBootstrap,
  AxisNavigationItem,
} from '../bootstrap/publicBootstrap';

/** Resolves an available declared capability; route text never grants ownership. */
export function copilotWorkspaceNavigation(
  bootstrap: AxisAuthenticatedBootstrap,
  workspaceCode:
    | 'copilot.workspace'
    | 'copilot.knowledge'
    | 'copilot.usage'
    | 'copilot.administration'
    | 'copilot.activity' = 'copilot.workspace',
  viewCode: 'overview' | 'sources' | 'support' | 'conversations' = 'overview',
): AxisNavigationItem | undefined {
  return bootstrap.navigation.find(
    (item) =>
      item.moduleName === 'copilotApi' &&
      item.backendWorkspace?.renderer === 'axis.workspace.native' &&
      item.backendWorkspace.workspaceCode === workspaceCode &&
      item.backendWorkspace.viewCode === viewCode &&
      !['DISABLED', 'HIDDEN'].includes(item.featureState ?? 'ACTIVE') &&
      ['UP', 'DEGRADED'].includes(item.availability),
  );
}

/** Uses the same authorised Ask Copilot entry as the sidebar. */
export function copilotConversationNavigation(bootstrap: AxisAuthenticatedBootstrap) {
  return bootstrap.navigation.find(
    (item) =>
      item.moduleName === 'copilotApi' &&
      item.id === 'assistant' &&
      !['DISABLED', 'HIDDEN'].includes(item.featureState ?? 'ACTIVE') &&
      ['UP', 'DEGRADED'].includes(item.availability),
  );
}

/** Lists the permission-filtered business tasks from the overview's own sidebar group. */
export function copilotJourneyNavigation(
  bootstrap: AxisAuthenticatedBootstrap,
  overview: AxisNavigationItem,
) {
  const group = overview.group?.id;
  if (!group) return [];
  return bootstrap.navigation
    .filter(
      (item) =>
        item.moduleName === overview.moduleName &&
        item.group?.id === group &&
        item.id !== overview.id &&
        !item.parentId &&
        item.help?.summary &&
        !['DISABLED', 'HIDDEN'].includes(item.featureState ?? 'ACTIVE') &&
        ['UP', 'DEGRADED'].includes(item.availability),
    )
    .sort((left, right) => left.order - right.order);
}
