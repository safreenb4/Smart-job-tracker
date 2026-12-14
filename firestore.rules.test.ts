/**
 * Phase 0 Security Rules Verification Specification & Payload Harness.
 * Defines the "Dirty Dozen" adversarial payloads and verifies that every payload
 * violates the hardened Firestore security rules invariants (must return PERMISSION_DENIED).
 */

export interface AdversarialCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expectedOutcome: 'PERMISSION_DENIED';
  enforcedByPillar: string;
}

export const DIRTY_DOZEN_PAYLOADS: AdversarialCase[] = [
  {
    id: 1,
    name: 'Shadow Field Injection on Profile Create',
    operation: 'create',
    path: '/users/user_a',
    auth: { uid: 'user_a', email_verified: true },
    payload: {
      uid: 'user_a',
      email: 'alice@example.com',
      fullName: 'Alice',
      avatarUrl: '',
      phone: '',
      location: '',
      headline: '',
      linkedinUrl: '',
      portfolioUrl: '',
      authProvider: 'google',
      googleConnected: true,
      googleEmail: 'alice@example.com',
      isAdmin: true,
    },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByPillar: 'Pillar 2: Validation Blueprints (hasOnly key gate)',
  },
  {
    id: 2,
    name: 'Identity Spoofing on Profile Create',
    operation: 'create',
    path: '/users/user_a',
    auth: { uid: 'user_a', email_verified: true },
    payload: {
      uid: 'user_b',
      email: 'alice@example.com',
      fullName: 'Alice',
    },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByPillar: 'Pillar 2: Identity Integrity (data.uid == request.auth.uid)',
  },
  {
    id: 3,
    name: 'Cross-User PII Read',
    operation: 'get',
    path: '/users/user_a',
    auth: { uid: 'user_b', email_verified: true },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByPillar: 'Pillar 6: PII Isolation (isOwner gate)',
  },
  {
    id: 4,
    name: 'User Directory Scraping',
    operation: 'list',
    path: '/users',
    auth: { uid: 'user_a', email_verified: true },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByPillar: 'Pillar 6 & 8: No blanket list on /users',
  },
  {
    id: 5,
    name: 'Unverified Email Write',
    operation: 'create',
    path: '/users/user_a',
    auth: { uid: 'user_a', email_verified: false },
    payload: { uid: 'user_a', email: 'spoof@example.com', fullName: 'Spoofer' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByPillar: 'Verified Users Mandate (email_verified == true)',
  },
  {
    id: 6,
    name: 'Immutable createdAt Tampering',
    operation: 'update',
    path: '/users/user_a',
    auth: { uid: 'user_a', email_verified: true },
    payload: { createdAt: '1999-01-01T00:00:00Z' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByPillar: 'Immortal Field Rule & affectedKeys().hasOnly()',
  },
  {
    id: 7,
    name: 'Client-Spoofed updatedAt Timestamp',
    operation: 'update',
    path: '/users/user_a',
    auth: { uid: 'user_a', email_verified: true },
    payload: { fullName: 'Alice Edited', updatedAt: '2020-01-01T00:00:00Z' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByPillar: 'Temporal Integrity (incoming().updatedAt == request.time)',
  },
  {
    id: 8,
    name: 'Oversized Avatar Blob Injection',
    operation: 'update',
    path: '/users/user_a',
    auth: { uid: 'user_a', email_verified: true },
    payload: { avatarUrl: `data:image/png;base64,${'A'.repeat(2048)}` },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByPillar: 'Mandatory String Size Enforcement (avatarUrl.size() <= 512)',
  },
  {
    id: 9,
    name: 'Path ID Poisoning',
    operation: 'create',
    path: `/users/user_a/applications/${'x'.repeat(200)}`,
    auth: { uid: 'user_a', email_verified: true },
    payload: { uid: 'user_a', companyName: 'Acme', jobTitle: 'SWE' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByPillar: 'Pillar 3: Path Variable Hardening (isValidId)',
  },
  {
    id: 10,
    name: 'Orphaned Application Write Without Parent Profile',
    operation: 'create',
    path: '/users/ghost_user/applications/app_1',
    auth: { uid: 'ghost_user', email_verified: true },
    payload: { uid: 'ghost_user', companyName: 'Acme', jobTitle: 'SWE' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByPillar: 'Pillar 1: Master Gate parent exists(/users/userId)',
  },
  {
    id: 11,
    name: 'Invalid Status Enum Injection',
    operation: 'update',
    path: '/users/user_a/applications/app_1',
    auth: { uid: 'user_a', email_verified: true },
    payload: { status: 'SuperAdminBypass' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByPillar: 'Pillar 2: Strict Status Enum Validation',
  },
  {
    id: 12,
    name: 'Shadow Update on Application',
    operation: 'update',
    path: '/users/user_a/applications/app_1',
    auth: { uid: 'user_a', email_verified: true },
    payload: { status: 'Offered', verifiedByAdmin: true },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByPillar: 'Action-Based Update Pattern & affectedKeys().hasOnly()',
  },
];
