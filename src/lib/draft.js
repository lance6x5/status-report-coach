import { DEFAULT_TEMPLATE_ID } from './templates.js';
import { normalizeOptions } from './prompt.js';

export const SAFETY_TEXT = "Don't paste confidential or employer-restricted information. Follow your organization's AI policy.";

/** A fresh, empty working draft. */
export function blankDraft(templateId = DEFAULT_TEMPLATE_ID) {
  return { options: normalizeOptions({}), templateId, notes: '', report: null, reportId: null, source: null };
}
