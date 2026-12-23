import type {
  AxisAuthenticatedBootstrap,
  AxisNavigationItem,
} from '../../bootstrap/publicBootstrap';
import type {
  LoyaltyCopy,
  TransferSettings,
  ParticipantWallet,
  CreditCommand,
  CreditReceipt,
  LoyaltyView,
} from './loyaltyClient';
export const copy: LoyaltyCopy = {
  title: 'Loyalty',
  message: '',
  walletTitle: 'Wallet',
  settingsTitle: 'Transfer settings',
  creditTitle: 'Enterprise test credit',
  load: 'Load',
  refresh: 'Refresh',
  unavailable: 'Owner evidence is unavailable.',
  emptyWallet: 'No wallet exists for this participant.',
  emptyBalances: 'No reward balances.',
  emptyEntries: 'No recent ledger entries.',
  owner: 'Owner',
  actor: 'Actor',
  walletCode: 'Wallet code',
  status: 'Status',
  programCode: 'Program code',
  rewardTypeCode: 'Reward type code',
  name: 'Reward',
  precision: 'Precision',
  available: 'Available',
  reserved: 'Reserved',
  earned: 'Earned',
  spent: 'Spent',
  expired: 'Expired',
  reversed: 'Reversed',
  transferEligible: 'Transfer eligible',
  transferFeeAmount: 'Transfer fee',
  ledger: 'Recent ledger entries',
  code: 'Code',
  entryType: 'Entry type',
  amount: 'Amount',
  sourceType: 'Source type',
  sourceCode: 'Source code',
  postedAt: 'Posted at',
  outgoingEnabled: 'Outgoing transfers',
  incomingEnabled: 'Incoming transfers',
  maximumAmount: 'Maximum transfer amount',
  maximumDailyAmount: 'Maximum daily amount',
  maximumDailyCount: 'Maximum daily count',
  inherited: 'Inherited',
  selected: 'Selected',
  inherit: 'Use framework value',
  enabled: 'Enabled',
  disabled: 'Disabled',
  noLimit: 'No selected limit',
  effective: 'Effective policy',
  selections: 'Enterprise selections',
  feeAmount: 'Fee amount',
  timeZone: 'Time zone',
  revision: 'Revision',
  review: 'Review',
  confirm: 'Confirm',
  cancel: 'Cancel',
  saved: 'Selections confirmed.',
  uncertain:
    'Outcome is unconfirmed. Retain this command and inspect or retry the same intent.',
  inspect: 'Inspect current selections',
  retry: 'Retry same command',
  reason: 'Reason',
  idempotencyKey: 'Command key',
  recoverOriginal: 'Recover original command',
  testOnly: 'Isolated test rewards only',
  creditConfirmed: 'Test credit receipt confirmed.',
  newCredit: 'New test credit',
  operationCode: 'Operation code',
  ledgerEntryCode: 'Ledger entry code',
  creditedAt: 'Credited at',
  invalid: 'Complete the selected values before review.',
  conflict: 'Selections changed. Review the current revision before saving.',
  working: 'Working',
  policyWarning:
    'Framework limits and transaction qualification remain owner-enforced.',
};
/** Build a navigation fixture for a particular Loyalty view. */
export function navigation(view: LoyaltyView): AxisNavigationItem {
  return {
    id: 'loyalty-' + view,
    moduleName: 'loyaltyWallet',
    label: copy.title,
    route:
      '/loyalty/' +
      (
        {
          wallet: 'wallet',
          transferSettings: 'transfer-settings',
          enterpriseTestCredit: 'enterprise-test-credits',
        } as const
      )[view],
    featureState: 'ACTIVE',
    availability: 'UP',
    backendWorkspace: {
      renderer: 'axis.workspace.native',
      contractVersion: 1,
      workspaceCode: 'loyalty.participation',
      viewCode: 'loyalty.' + view,
      title: copy.title,
    },
  } as AxisNavigationItem;
}
export const bootstrap = {
  tenantCode: 'tenant-a',
  navigation: [],
  moduleCatalog: {},
  moduleConnections: {
    loyaltyApi: [
      {
        endpoint: 'https://owner.example.test/nodics/loyaltyApi',
        state: 'UP',
        moduleName: 'loyaltyApi',
      },
    ],
  },
} as unknown as AxisAuthenticatedBootstrap;
export const settings: TransferSettings = {
  ownerType: 'ENTERPRISE',
  ownerCode: 'merchant',
  programCode: 'program',
  rewardTypeCode: 'points',
  revision: null,
  selections: {},
  effective: {
    enabled: true,
    incomingEnabled: true,
    outgoingEnabled: true,
    maximumAmount: '90',
    maximumDailyAmount: '120',
    maximumDailyCount: 8,
    feeAmount: '2.00',
    timeZone: 'Asia/Dubai',
  },
};
export const wallet: ParticipantWallet = {
  owner: { ownerType: 'ENTERPRISE', ownerCode: 'merchant', actorCode: 'operator' },
  wallet: {
    code: 'wallet',
    ownerType: 'ENTERPRISE',
    ownerCode: 'merchant',
    status: 'OPEN',
  },
  balances: [
    {
      code: 'balance',
      programCode: 'program',
      rewardTypeCode: 'points',
      name: 'Test points',
      precision: 2,
      available: '90.00',
      reserved: '10.00',
      earned: '100.00',
      spent: '0.00',
      expired: '0.00',
      reversed: '0.00',
      transferEligible: true,
      transferFeeAmount: '2.00',
    },
  ],
  entries: [
    {
      code: 'entry',
      programCode: 'program',
      rewardTypeCode: 'points',
      entryType: 'EARN',
      amount: '100.00',
      sourceType: 'TEST',
      sourceCode: 'receipt',
      postedAt: '2026-10-19T01:00:00Z',
    },
  ],
};
export const draft = {
  walletCode: 'test-wallet',
  programCode: 'program',
  rewardTypeCode: 'points',
  amount: '10.00',
  reason: 'Explicit isolated test allocation',
};
/** Model a test credit receipt using the submitted operation identity. */
export function receipt(command: CreditCommand): CreditReceipt {
  return {
    status: 'CREDITED',
    testOnly: true,
    operationCode: 'credit-operation',
    walletCode: command.walletCode,
    ownerType: 'ENTERPRISE',
    ownerCode: 'test-merchant',
    programCode: command.programCode,
    rewardTypeCode: command.rewardTypeCode,
    amount: command.amount,
    ledgerEntryCode: 'test-ledger',
    actorCode: 'superadmin',
    creditedAt: '2026-10-19T00:00:00Z',
  };
}
