import type { FieldErrors } from 'react-hook-form';
import type { TFunction } from 'i18next';
import type { ZodError } from 'zod';

export interface FlattenedFieldError {
  path: string;
  label: string;
  message: string;
}

/**
 * Maps machine registration/edit form field paths to their i18n label keys.
 */
export const MACHINE_FORM_FIELD_LABELS: Record<string, string> = {
  'basicInfo.brand': 'machines.registration.basicInfo.brand',
  'basicInfo.modelName': 'machines.registration.basicInfo.model',
  'basicInfo.serialNumber': 'machines.registration.basicInfo.serialNumber',
  'basicInfo.machineTypeName': 'machines.registration.basicInfo.machineType',
  'basicInfo.name': 'machines.registration.basicInfo.name',
  'basicInfo.description': 'machines.registration.basicInfo.description',
  'technicalSpecs.year': 'machines.registration.technicalSpecs.year',
  'technicalSpecs.operatingHours': 'machines.registration.technicalSpecs.operatingHours',
  'technicalSpecs.fuelType': 'machines.registration.technicalSpecs.fuelType',
  'technicalSpecs.currentLocation': 'machines.registration.technicalSpecs.currentLocation',
  'technicalSpecs.assignedTo': 'machines.registration.technicalSpecs.assignedTo',
  'technicalSpecs.usageSchedule': 'machines.registration.technicalSpecs.usageScheduleTitle',
  'technicalSpecs.usageSchedule.dailyHours': 'machines.registration.technicalSpecs.dailyHours',
  'technicalSpecs.usageSchedule.operatingDays': 'machines.registration.technicalSpecs.operatingDays',
  'technicalSpecs.attachments': 'machines.registration.technicalSpecs.attachments',
  'technicalSpecs.specialFeatures': 'machines.registration.technicalSpecs.specialFeatures',
  'technicalSpecs.machinePhotoUrl': 'machines.registration.photo.label',
};

/**
 * Recursively extracts leaf field errors from React Hook Form's nested FieldErrors object,
 * ignoring synthetic `root` errors.
 */
export function extractFieldErrors(
  errors: FieldErrors,
  t: TFunction,
  fieldLabelMap: Record<string, string> = MACHINE_FORM_FIELD_LABELS,
  prefix = ''
): FlattenedFieldError[] {
  const result: FlattenedFieldError[] = [];

  for (const [key, value] of Object.entries(errors)) {
    if (!value || key === 'root') continue;

    const path = prefix ? `${prefix}.${key}` : key;
    const maybeError = value as { message?: unknown; type?: unknown };

    if (typeof maybeError.message === 'string') {
      const labelKey = fieldLabelMap[path];
      const label = labelKey ? t(labelKey, { defaultValue: key }) : key;
      const message = t(maybeError.message, { defaultValue: maybeError.message });
      result.push({ path, label, message });
    } else if (typeof maybeError.type === 'string') {
      const labelKey = fieldLabelMap[path];
      const label = labelKey ? t(labelKey, { defaultValue: key }) : key;
      const message = t('machines.registration.confirmation.validationError');
      result.push({ path, label, message });
    } else if (typeof value === 'object') {
      result.push(
        ...extractFieldErrors(value as FieldErrors, t, fieldLabelMap, path)
      );
    }
  }

  return result;
}

/**
 * Extracts leaf field errors directly from a ZodError (avoids stale RHF render snapshots).
 */
export function extractZodFieldErrors(
  zodError: ZodError,
  t: TFunction,
  fieldLabelMap: Record<string, string> = MACHINE_FORM_FIELD_LABELS
): FlattenedFieldError[] {
  const seen = new Set<string>();
  const result: FlattenedFieldError[] = [];

  for (const issue of zodError.issues) {
    const path = issue.path.join('.');
    if (!path || seen.has(path)) continue;
    seen.add(path);

    const fallbackName = String(issue.path[issue.path.length - 1] ?? path);
    const labelKey = fieldLabelMap[path];
    const label = labelKey ? t(labelKey, { defaultValue: fallbackName }) : fallbackName;
    const message = t(issue.message, { defaultValue: issue.message });
    result.push({ path, label, message });
  }

  return result;
}

/**
 * Formats extracted field errors into a single human-readable error message
 * explicitly naming each affected field.
 */
export function formatValidationErrorMessage(
  baseMessage: string,
  fieldErrors: FlattenedFieldError[]
): string {
  if (fieldErrors.length === 0) return baseMessage;
  const details = fieldErrors.map((e) => `${e.label}: ${e.message}`).join('; ');
  return `${baseMessage}: ${details}`;
}
