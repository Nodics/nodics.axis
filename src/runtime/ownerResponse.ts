/**
 * @module axis/runtime/ownerResponse
 * @description Checks the common Nodics reply before a client interprets its specific result.
 * @owner nodics.axis
 * @customization Keep business decisions and operation-specific evidence with the originating owner.
 */
export function isOwnerResponse(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const envelope = value as Record<string, unknown>;
  return !(
    envelope.success === false ||
    envelope.failed === true ||
    envelope.acknowledged === false ||
    ('data' in envelope && 'result' in envelope) ||
    envelope.error ||
    (envelope.code !== undefined &&
      (typeof envelope.code !== 'string' || envelope.code.startsWith('ERR_'))) ||
    (envelope.errors !== undefined &&
      (!Array.isArray(envelope.errors) || envelope.errors.length > 0))
  );
}
