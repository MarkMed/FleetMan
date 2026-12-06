import { z } from 'zod';
import { 
  CreateMachineRequestSchema as BaseCreateMachineRequestSchema,
} from './machine.contract';
import { DayOfWeek } from '@packages/domain';

// ============================
// Machine Registration - Frontend Specific Wizard Schemas
// ============================
// STRATEGY: Adaptar los schemas existentes para el flujo de wizard multi-step
// TODO: Evaluar si estos schemas específicos del frontend deberían ir en @models

/**
 * Schema para Step 1: Información básica (basado en CreateMachineRequestSchema)
 * Incluye solo los campos necesarios para el primer paso del wizard
 */
export const MachineBasicInfoSchema = z.object({
  // Campos requeridos del dominio
  serialNumber: BaseCreateMachineRequestSchema.shape.serialNumber,
  brand: BaseCreateMachineRequestSchema.shape.brand,
  modelName: BaseCreateMachineRequestSchema.shape.modelName,
  // LEGACY: machineTypeId replaced by free-text machineTypeName
  // machineTypeId: BaseCreateMachineRequestSchema.shape.machineTypeId,
  machineTypeName: BaseCreateMachineRequestSchema.shape.machineTypeName,
  
  // Campos adicionales para el wizard UI
  name: z.string().min(2).max(100),
  description: z.string().max(500).optional(),
  nickname: BaseCreateMachineRequestSchema.shape.nickname.optional(),
  
  // TODO: ownerId y createdById deberían venir del contexto de usuario autenticado
  // Por ahora los incluimos como opcionales para el wizard
  ownerId: z.string().optional(),
  createdById: z.string().optional(),
});

/**
 * Determina si el usuario ingresó al menos un dato en usageSchedule
 * (dailyHours u operatingDays). Si ambos están vacíos, el campo completo
 * se normaliza a undefined para respetar su carácter opcional.
 */
export const hasUsageScheduleValue = (val: unknown): boolean => {
  if (!val || typeof val !== 'object') return false;
  const { dailyHours, operatingDays } = val as {
    dailyHours?: unknown;
    operatingDays?: unknown;
  };
  const hasHours =
    dailyHours !== undefined &&
    dailyHours !== null &&
    dailyHours !== '' &&
    !(typeof dailyHours === 'number' && Number.isNaN(dailyHours));
  const hasDays = Array.isArray(operatingDays) && operatingDays.length > 0;
  return hasHours || hasDays;
};

/**
 * Schema para Step 2: Especificaciones técnicas - SIMPLIFICADO
 * Incluye solo los campos especificados + ubicación básica
 * ✨ UPDATED: Task 3.2a - Agregados assignedTo, usageSchedule, machinePhotoUrl
 */
export const MachineTechnicalSpecsSchema = z.object({
  // Campos requeridos
  year: z.number({
      required_error: 'machines.registration.errors.yearRequired',
      invalid_type_error: 'machines.registration.errors.yearRequired',
    })
    .int('machines.registration.errors.yearInt')
    .min(1990, 'machines.registration.errors.yearMin')
    .max(2030, 'machines.registration.errors.yearMax'),
  
  // Campos opcionales técnicos
  operatingHours: z.number({
      invalid_type_error: 'machines.registration.errors.operatingHoursInvalid',
    })
    .min(0, 'machines.registration.errors.operatingHoursMin')
    .optional(),
  fuelType: z.enum([
    'ELECTRIC_LITHIUM',
    'ELECTRIC_LEAD_ACID',
    'DIESEL',
    'LPG',
    'GASOLINE',
    'BIFUEL',
    'HYBRID'
  ]).optional(),
  attachments: z.array(z.string()).optional(),
  specialFeatures: z.array(z.string()).optional(),
  
  // Ubicación básica (movido desde LocationInfo)
  currentLocation: z.string()
    .max(100, 'machines.registration.errors.currentLocationMax')
    .optional(),
  isActive: z.boolean().default(true),
  
  // ✨ NUEVOS CAMPOS - Task 3.2a
  
  // [Campo 1] Persona asignada a la máquina
  assignedTo: z.string()
    .max(100, 'machines.registration.errors.assignedToMax')
    .trim()
    .optional(),
  
  // [Campo 2] Programación de uso (para alertas de mantenimiento)
  // Ambos campos son opcionales si quedan vacíos; si el usuario ingresa al menos uno, ambos son requeridos
  usageSchedule: z.preprocess(
    (val) => (hasUsageScheduleValue(val) ? val : undefined),
    z.object({
      dailyHours: z.number({
          required_error: 'machines.registration.errors.dailyHoursRequired',
          invalid_type_error: 'machines.registration.errors.dailyHoursRequired',
        })
        .int('machines.registration.errors.dailyHoursInt')
        .min(1, 'machines.registration.errors.dailyHoursMin')
        .max(24, 'machines.registration.errors.dailyHoursMax'),
      operatingDays: z.array(z.nativeEnum(DayOfWeek), {
          required_error: 'machines.registration.errors.operatingDaysRequired',
          invalid_type_error: 'machines.registration.errors.operatingDaysRequired',
        })
        .min(1, 'machines.registration.errors.operatingDaysMin')
        .max(7, 'machines.registration.errors.operatingDaysMax')
        .refine(
          (days) => new Set(days).size === days.length,
          { message: 'machines.registration.errors.operatingDaysUnique' }
        )
    }).optional()
  ),
  
  // [Campo 3] URL de foto (preparación para Cloudinary)
  // Permite string vacío O URL válida (refinamiento condicional)
  machinePhotoUrl: z.string()
    .trim()
    .max(500, 'machines.registration.errors.machinePhotoUrlMax')
    .refine(
      (val) => val === '' || z.string().url().safeParse(val).success,
      { message: 'machines.registration.errors.machinePhotoUrlInvalid' }
    )
    .optional()
    .or(z.literal('')),
});

// ❌ MachineLocationInfoSchema OBLITERATED - moved to TechnicalSpecs

/**
 * Schema completo para el wizard de registro de máquina - SIMPLIFICADO
 * Solo 2 steps: BasicInfo + TechnicalSpecs (con ubicación incluida)
 * ✨ UPDATED: Agregado addPhotoLater para permitir skip de foto
 */
export const MachineRegistrationSchema = z.object({
  basicInfo: MachineBasicInfoSchema,
  technicalSpecs: MachineTechnicalSpecsSchema,
  
  // UI-only field: Checkbox to skip photo upload
  // Not sent to backend - only used for wizard validation
  addPhotoLater: z.boolean().optional().default(false),
});

// ============================
// Mapping hacia CreateMachineRequestSchema
// ============================
// TODO: Crear mapper function que convierta MachineRegistrationData a CreateMachineRequest
// Esto permite mantener separados los concerns del UI vs API

/**
 * Request final para crear máquina (reusa el schema base del dominio)
 */
export const CreateMachineFromWizardRequestSchema = BaseCreateMachineRequestSchema;

/**
 * Response de máquina creada (reusa el schema base)
 */
export const CreateMachineFromWizardResponseSchema = z.object({
  id: z.string().uuid(),
  serialNumber: z.string(),
  brand: z.string(),
  modelName: z.string(),
  status: z.enum(['ACTIVE', 'MAINTENANCE', 'OUT_OF_SERVICE', 'RETIRED']),
  createdAt: z.string(),
  updatedAt: z.string(),
});

// ============================
// Types
// ============================

export type MachineBasicInfo = z.infer<typeof MachineBasicInfoSchema>;
export type MachineTechnicalSpecs = z.infer<typeof MachineTechnicalSpecsSchema>;
export type MachineRegistrationData = z.infer<typeof MachineRegistrationSchema>;

export type CreateMachineFromWizardRequest = z.infer<typeof CreateMachineFromWizardRequestSchema>;
export type CreateMachineFromWizardResponse = z.infer<typeof CreateMachineFromWizardResponseSchema>;

// ============================
// Validation Helpers
// ============================

/**
 * Helper para validar cada step individualmente
 * TODO: Considerar usar un ValidationService en lugar de funciones estáticas
 */
export const validateMachineStep = {
  basicInfo: (data: Partial<MachineBasicInfo>) => {
    return MachineBasicInfoSchema.safeParse(data);
  },
  technicalSpecs: (data: Partial<MachineTechnicalSpecs>) => {
    return MachineTechnicalSpecsSchema.safeParse(data);
  },
  complete: (data: Partial<MachineRegistrationData>) => {
    return MachineRegistrationSchema.safeParse(data);
  },
};

// ============================
// Default Values
// ============================
// TODO: Considerar mover defaults a un DefaultsService o similar

export const defaultMachineRegistrationData: Partial<MachineRegistrationData> = {
  basicInfo: {
    serialNumber: '',
    brand: '',
    modelName: '',
    // LEGACY: machineTypeId replaced by machineTypeName
    // machineTypeId: '',
    machineTypeName: '',
    name: '',
    description: '',
    nickname: '',
    ownerId: undefined,
    createdById: undefined,
  },
  technicalSpecs: {
    year: new Date().getFullYear(),
    operatingHours: 0,
    fuelType: undefined,
    attachments: [],
    specialFeatures: [],
    currentLocation: '',
    isActive: true,
    // ✨ NUEVOS - Task 3.2a
    assignedTo: '',
    usageSchedule: undefined,
    machinePhotoUrl: '',
  },
  // UI-only field
  addPhotoLater: false,
};