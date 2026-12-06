/**
 * Phase 0 Payload-First Security TDD Spec for Swad 41 Firestore Rules.
 * Verifies that all "Dirty Dozen" adversarial payloads are rejected by firestore.rules.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Shadow Field Injection on Order Create',
    collection: '/orders/ord-999-shadow',
    operation: 'create',
    auth: null,
    payload: {
      id: 'ord-999-shadow',
      restaurantId: 'swad-41',
      status: 'placed',
      isFreeGhostField: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Order Status Spoofing on Create',
    collection: '/orders/ord-999-spoof',
    operation: 'create',
    auth: null,
    payload: { id: 'ord-999-spoof', restaurantId: 'swad-41', status: 'completed' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Orphaned Order Without OrderContact Batch',
    collection: '/orders/ord-999-orphan',
    operation: 'create',
    auth: null,
    payload: { id: 'ord-999-orphan', restaurantId: 'swad-41', status: 'placed' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Unauthenticated PII Read on orderContacts',
    collection: '/orderContacts/ord-107-abc',
    operation: 'get',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Unverified Email Admin Spoofing',
    collection: '/restaurants/swad-41',
    operation: 'update',
    auth: { uid: 'spoof-uid', email: 'designerpin2@gmail.com', email_verified: false },
    payload: { name: 'Hacked Cafe' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Self-Assigned Super Admin Escalation',
    collection: '/admins/attacker-uid',
    operation: 'create',
    auth: { uid: 'attacker-uid', email: 'attacker@example.com', email_verified: true },
    payload: { uid: 'attacker-uid', email: 'attacker@example.com', role: 'super_admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Path Variable ID Poisoning',
    collection: '/orders/invalid!id$with*symbols',
    operation: 'create',
    auth: null,
    payload: { id: 'invalid!id$with*symbols', restaurantId: 'swad-41', status: 'placed' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Client-Forged Backdated Timestamp',
    collection: '/orders/ord-999-time',
    operation: 'create',
    auth: null,
    payload: { id: 'ord-999-time', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Unbounded Line Items Array Attack',
    collection: '/orders/ord-999-dos',
    operation: 'create',
    auth: null,
    payload: { id: 'ord-999-dos', items: Array.from({ length: 60 }, (_, i) => ({ name: `Item ${i}` })) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable Order Total Tampering on Update',
    collection: '/orders/ord-107-abc',
    operation: 'update',
    auth: { uid: 'admin-uid', email: 'designerpin2@gmail.com', email_verified: true },
    payload: { status: 'preparing', total: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Public Financial Expense Scraping',
    collection: '/restaurants/swad-41/expenses',
    operation: 'list',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Token Counter Rollback Attack',
    collection: '/counters/global',
    operation: 'update',
    auth: null,
    payload: { nextToken: 1 },
    expected: 'PERMISSION_DENIED',
  },
];
