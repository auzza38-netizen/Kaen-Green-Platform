/**
 * Payload-First Security Test Specification for Firestore Rules
 * Verifies that all Dirty Dozen adversarial payloads are denied by firestore.rules.
 */
export const DIRTY_DOZEN_CASES = [
  { name: 'unauthenticated_users_read', expected: 'PERMISSION_DENIED' },
  { name: 'self_assigned_admin_role_on_create', expected: 'PERMISSION_DENIED' },
  { name: 'unverified_master_admin_email_spoof', expected: 'PERMISSION_DENIED' },
  { name: 'cross_user_pii_get', expected: 'PERMISSION_DENIED' },
  { name: 'unscoped_users_list_by_member', expected: 'PERMISSION_DENIED' },
  { name: 'member_self_approve_update', expected: 'PERMISSION_DENIED' },
  { name: 'ghost_field_shadow_write', expected: 'PERMISSION_DENIED' },
  { name: 'unapproved_user_workspace_read', expected: 'PERMISSION_DENIED' },
  { name: 'oversized_document_id_poisoning', expected: 'PERMISSION_DENIED' },
  { name: 'client_timestamp_spoofing', expected: 'PERMISSION_DENIED' },
  { name: 'non_admin_update_after_delivered_terminal_state', expected: 'PERMISSION_DENIED' },
  { name: 'owner_uid_spoof_on_create', expected: 'PERMISSION_DENIED' }
] as const;
