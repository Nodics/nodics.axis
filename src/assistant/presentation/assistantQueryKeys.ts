import type { AssistantPresentationScope } from './assistantPresentationContracts';

/** Separate cached assistant requests by their active access context. */
export function assistantQueryScopeKey(scope: AssistantPresentationScope) {
  return ['assistant', scope.enterpriseCode, scope.employeeId] as const;
}

/** Build the scoped query key for the conversation list. */
export function assistantConversationsQueryKey(scope: AssistantPresentationScope) {
  return [...assistantQueryScopeKey(scope), 'conversations'] as const;
}

/** Identify one conversation within the active query scope. */
export function assistantConversationQueryKey(
  scope: AssistantPresentationScope,
  conversationCode: string,
) {
  return [...assistantConversationsQueryKey(scope), conversationCode] as const;
}

/** Identify a turn within the scoped conversation cache. */
export function assistantTurnQueryKey(
  scope: AssistantPresentationScope,
  conversationCode: string,
  turnCode: string,
) {
  return [
    ...assistantConversationQueryKey(scope, conversationCode),
    'turn',
    turnCode,
  ] as const;
}
