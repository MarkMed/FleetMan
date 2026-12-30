# Tarea 3.2a - Machine Registration Enhancement

**Sprint:** #8  
**Fecha:** 13 de Diciembre de 2025  
**Estimación:** 14-15hs (ajustada por UsageSchedule VO)  
**Estado:** 🔄 En progreso

---

## 🎯 Objetivo

Implementar mejoras agrupadas al modelo y formulario de registro de máquinas en una sola pasada por eficiencia. Esta tarea agrupa las subtareas [5], [6], [7], [8] y prepara para [9] (sistema de fotos).

**Tareas agrupadas:**
- ✅ [6.5] QuickCheck user tracking (completada previamente)
- [ ] [5] Campo "Asignar a" (`assignedTo`)
- [ ] [6] Fix display tipo máquina (mapping enum → labels)
- [ ] [7] Fix validación `powerSource` en backend
- [ ] [8] Tasa de Uso (`dailyHours` + `weeklyDays`)
- [ ] [NUEVA] Campo `machinePhotoUrl` (preparación para sistema fotos)

---

## 📋 Scope Detallado

### **Nuevos Campos en Machine Model:**

```typescript
enum DayOfWeek {
  SUN = 'SUN',
  MON = 'MON',
  TUE = 'TUE',
  WED = 'WED',
  THU = 'THU',
  FRI = 'FRI',
  SAT = 'SAT'
}

interface UsageSchedule {
  dailyHours: number;           // 1-24 horas por día
  operatingDays: DayOfWeek[];   // Días específicos de operación
}

interface Machine {
  // ... campos existentes ...
  
  // [5] NUEVO - Asignado a (temporal string, futuro: userId)
  assignedTo?: string;
  
  // [8] NUEVO - Programación de uso (foundation para alertas y cronjobs)
  usageSchedule?: UsageSchedule;
  
  // [NUEVA] Preparación para sistema fotos
  machinePhotoUrl?: string;
  
  // [6] EXISTENTE - Tipo de máquina (ya existe, mejorar display)
  type: MachineType;  // EXCAVATOR, CRANE, FORKLIFT, etc.
  
  // [7] EXISTENTE - Fuente de energía (ya existe, fix validación)
  technicalSpecs: {
    fuelType?: FuelType;  // DIESEL, ELECTRIC_LITHIUM, etc.
    // ... otros specs
  };
}
```

---

## 🏗️ Implementación por Capas

### **FASE 1: Domain + Persistence (Backend)**
**Estimación:** 5-6hs

#### ✅ **1.1 Actualizar Domain Models**
**Archivos:**
- `apps/backend/src/domain/models/Machine.ts`
- `apps/backend/src/domain/value-objects/UsageSchedule.ts` (NUEVO)
- `apps/shared/contracts/src/dtos/machine.dto.ts`
- `apps/shared/contracts/src/enums/DayOfWeek.ts` (NUEVO)

**Tareas:**
- [ ] Crear enum `DayOfWeek` en contracts:
  ```typescript
  // apps/shared/contracts/src/enums/DayOfWeek.ts
  export enum DayOfWeek {
    SUN = 'SUN',
    MON = 'MON',
    TUE = 'TUE',
    WED = 'WED',
    THU = 'THU',
    FRI = 'FRI',
    SAT = 'SAT'
  }
  ```
- [ ] Agregar campo `assignedTo?: string` al interface Machine
- [ ] Crear Value Object `UsageSchedule` con métodos útiles:
  ```typescript
  // apps/backend/src/domain/value-objects/UsageSchedule.ts
  import { DayOfWeek } from '@contracts';
  
  export class UsageSchedule {
    constructor(
      public readonly dailyHours: number,
      public readonly operatingDays: DayOfWeek[]
    ) {
      this.validate();
    }
    
    private validate(): void {
      if (this.dailyHours < 1 || this.dailyHours > 24) {
        throw new Error('dailyHours must be between 1 and 24');
      }
      if (this.operatingDays.length === 0) {
        throw new Error('Must have at least one operating day');
      }
      // No duplicados
      if (new Set(this.operatingDays).size !== this.operatingDays.length) {
        throw new Error('Duplicate operating days not allowed');
      }
    }
    
    // Métodos útiles para cronjobs y lógica de negocio
    isOperatingDay(day: DayOfWeek): boolean {
      return this.operatingDays.includes(day);
    }
    
    get weeklyHours(): number {
      return this.dailyHours * this.operatingDays.length;
    }
    
    get daysPerWeek(): number {
      return this.operatingDays.length;
    }
    
    // Para uso en cronjobs diarios
    shouldAccumulateHoursToday(): boolean {
      const today = new Date().getDay(); // 0=Sunday, 1=Monday, ...
      const dayMap: DayOfWeek[] = [
        DayOfWeek.SUN, DayOfWeek.MON, DayOfWeek.TUE, 
        DayOfWeek.WED, DayOfWeek.THU, DayOfWeek.FRI, DayOfWeek.SAT
      ];
      return this.isOperatingDay(dayMap[today]);
    }
  }
  ```
- [ ] Agregar campo `usageSchedule?: UsageSchedule` al Machine model
- [ ] Agregar campo `machinePhotoUrl?: string` al Machine model
- [ ] Verificar que `MachineType` enum existe y tiene todos los tipos
- [ ] Verificar que `FuelType` enum existe y coincide con frontend

---

#### ✅ **1.2 Actualizar Persistence (Mongoose Schema)**
**Archivos:**
- `apps/backend/src/infrastructure/persistence/schemas/MachineSchema.ts`

**Tareas:**
- [ ] Agregar campo `assignedTo` (tipo String, opcional)
  ```typescript
  assignedTo: { type: String, required: false }
  ```
- [ ] Agregar subdocumento `usageSchedule` (embedded):
  ```typescript
  usageSchedule: {
    type: {
      dailyHours: { 
        type: Number, 
        required: true, 
        min: 1, 
        max: 24 
      },
      operatingDays: {
        type: [String],
        required: true,
        enum: ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'],
        validate: {
          validator: function(v: string[]) {
            // Al menos 1 día, sin duplicados
            return v.length > 0 && v.length <= 7 && 
                   new Set(v).size === v.length;
          },
          message: 'Must have 1-7 unique operating days'
        }
      }
    },
    required: false
  }
  ```
- [ ] Agregar campo `machinePhotoUrl` (tipo String, opcional)
- [ ] Verificar que `fuelType` en `technicalSpecs` usa enum correcto
- [ ] Verificar índices si aplica

---

#### ✅ **1.3 Actualizar Contracts (DTOs Zod)**
**Archivos:**
- `apps/shared/contracts/src/dtos/machine.dto.ts`

**Tareas:**
- [ ] Agregar validación `assignedTo` en `CreateMachineDTO`:
  ```typescript
  assignedTo: z.string().optional()
  ```
- [ ] Agregar validación `usageSchedule` en `CreateMachineDTO`:
  ```typescript
  import { DayOfWeek } from '../enums/DayOfWeek';
  
  usageSchedule: z.object({
    dailyHours: z.number().int().min(1).max(24),
    operatingDays: z.array(
      z.nativeEnum(DayOfWeek)
    ).min(1).max(7).refine(
      (days) => new Set(days).size === days.length,
      { message: 'Operating days must be unique' }
    )
  }).optional()
  ```
- [ ] Agregar validación `machinePhotoUrl` en `CreateMachineDTO`:
  ```typescript
  machinePhotoUrl: z.string().url().optional()
  ```
- [ ] **[CRÍTICO - Tarea 7]** Verificar y fix validación `fuelType`:
  - Actualizar enum `FUEL_TYPE` en contracts para que coincida con frontend:
    ```typescript
    export enum FUEL_TYPE {
      ELECTRIC_LITHIUM = 'ELECTRIC_LITHIUM',
      ELECTRIC_LEAD_ACID = 'ELECTRIC_LEAD_ACID',
      DIESEL = 'DIESEL',
      LPG = 'LPG',
      GASOLINE = 'GASOLINE',
      BIFUEL = 'BIFUEL',
      HYBRID = 'HYBRID'
    }
    ```
  - Ver lista actual en frontend: [`TechnicalSpecsStep.tsx:23-31`](file:///c:/MarkMed/Programming/FleetMan/FleetMan/apps/frontend/src/screens/machines/machine-registration/steps/TechnicalSpecsStep.tsx#L23-L31)
  - Asegurar que DTO acepta estos valores
- [ ] Aplicar mismos cambios en `UpdateMachineDTO`

---

#### ✅ **1.4 Verificar Repositorios**
**Archivos:**
- `apps/backend/src/infrastructure/persistence/repositories/MachineRepository.ts`

**Tareas:**
- [ ] Verificar que mappers incluyen nuevos campos
- [ ] Asegurar que `create()` persiste `assignedTo`, `usageRate`, `machinePhotoUrl`
- [ ] Asegurar que `update()` maneja correctamente nuevos campos
- [ ] Verificar que queries traen todos los campos

---

#### ✅ **1.5 Uild & Test Packages**
**Comando:**
```bash
cd apps/shared/contracts
pnpm build

cd ../../backend
pnpm build
```

**Tareas:**
- [ ] Verificar que no hay errores de TypeScript
- [ ] Verificar que contracts se buildea correctamente
- [ ] Resolver cualquier error de tipos

---

### **FASE 2: Application Layer (Backend)**
**Estimación:** 1.5-2hs

#### ✅ **2.1 Actualizar Use Cases**
**Archivos:**
- `apps/backend/src/application/use-cases/machines/CreateMachineUseCase.ts`
- `apps/backend/src/application/use-cases/machines/UpdateMachineUseCase.ts`

**Tareas:**
- [ ] Verificar que `CreateMachineUseCase` aplica validaciones:
  - `assignedTo` es string válido
  - `usageSchedule.dailyHours` entre 1-24
  - `usageSchedule.operatingDays` contiene al menos 1 día válido del enum `DayOfWeek`
  - `usageSchedule.operatingDays` no tiene duplicados
  - `machinePhotoUrl` es URL válida si se provee
  - `fuelType` es valor del enum `FUEL_TYPE`
- [ ] Verificar manejo de errores con mensajes descriptivos
- [ ] Actualizar `UpdateMachineUseCase` para permitir actualizar nuevos campos
- [ ] Asegurar que UsageSchedule VO se instancia correctamente al crear/actualizar máquina
- [ ] Ejemplo de instanciación:
  ```typescript
  if (dto.usageSchedule) {
    machine.usageSchedule = new UsageSchedule(
      dto.usageSchedule.dailyHours,
      dto.usageSchedule.operatingDays
    );
  }
  ```

---

#### ✅ **2.2 Actualizar Controllers**
**Archivos:**
- `apps/backend/src/interfaces/http/controllers/MachineController.ts`

**Tareas:**
- [ ] Verificar que controller pasa nuevos campos a use cases
- [ ] Asegurar respuestas de error apropiadas
- [ ] Verificar que DTOs se validan antes de llegar al use case

---

#### ✅ **2.3 Actualizar Documentación Swagger**
**Archivos:**
- `apps/backend/src/interfaces/http/controllers/MachineController.ts` (comentarios JSDoc)
- O archivo de spec Swagger si existe

**Tareas:**
- [ ] Actualizar comentarios JSDoc en endpoints `POST /machines`:
  ```typescript
  /**
   * @swagger
   * /machines:
   *   post:
   *     ...
   *     requestBody:
   *       content:
   *         application/json:
   *           schema:
   *             properties:
   *               assignedTo:
   *                 type: string
   *                 description: Persona asignada a la máquina
   *               usageRate:
   *                 type: object
   *                 properties:
   *                   dailyHours:
   *                     type: number
   *                     minimum: 1
   *                     maximum: 24
   *                   weeklyDays:
   *                     type: number
   *                     minimum: 1
   *                     maximum: 7
   *               machinePhotoUrl:
   *                 type: string
   *                 format: uri
   */
  ```
- [ ] Actualizar schema responses para incluir nuevos campos
- [ ] Verificar que Swagger UI renderiza correctamente

---

### **FASE 3: Frontend (Presentation)**
**Estimación:** 5-6hs

#### ✅ **3.1 Crear/Actualizar Estado Global - Machine Types**
**Objetivo:** Fetch machine types al cargar dashboard y guardar en Zustand

**Archivos a crear/modificar:**
- `apps/frontend/src/store/slices/machineTypesSlice.ts` (NUEVO)
- `apps/frontend/src/hooks/useMachineType.ts` (NUEVO)

**Tareas:**
- [ ] Crear slice Zustand para machine types:
  ```typescript
  // machineTypesSlice.ts
  interface MachineTypesState {
    types: Array<{ id: string; name: string }>;
    isLoaded: boolean;
    fetchTypes: () => Promise<void>;
    getTypeName: (id: string) => string;
  }
  
  const MACHINE_TYPE_LABELS: Record<string, string> = {
    EXCAVATOR: 'Excavadora',
    CRANE: 'Grúa',
    FORKLIFT: 'Montacargas',
    BULLDOZER: 'Bulldozer',
    LOADER: 'Cargadora',
    // ... agregar todos los tipos
  };
  ```
- [ ] Crear hook `useMachineType()`:
  ```typescript
  function useMachineType(typeId?: string) {
    const { getTypeName } = useMachineTypesStore();
    return typeId ? getTypeName(typeId) : 'N/A';
  }
  ```
- [ ] **[Tarea 6]** Implementar mapper de enum a labels español
- [ ] Llamar `fetchTypes()` al montar Dashboard
- [ ] Usar hook en componentes que muestran tipo de máquina

---

#### ✅ **3.2 Crear/Actualizar Estado Global - Fuel Types**
**Objetivo:** Similar a machine types pero para fuel types

**Archivos:**
- `apps/frontend/src/store/slices/fuelTypesSlice.ts` (NUEVO o integrar en config)
- `apps/frontend/src/hooks/useFuelType.ts` (NUEVO)

**Tareas:**
- [ ] Crear constante `FUEL_TYPE_LABELS`:
  ```typescript
  export const FUEL_TYPE_LABELS: Record<string, string> = {
    ELECTRIC_LITHIUM: 'Eléctrico (Litio)',
    ELECTRIC_LEAD_ACID: 'Eléctrico (Plomo Ácido)',
    DIESEL: 'Diesel',
    LPG: 'LPG (Gas)',
    GASOLINE: 'Nafta',
    BIFUEL: 'Bi-fuel',
    HYBRID: 'Hybrid'
  };
  ```
- [ ] Crear hook `useFuelType()` similar a `useMachineType()`
- [ ] Usar en componentes que muestran fuel type

---

#### ✅ **3.3 Actualizar TechnicalSpecsStep (Paso 2)**
**Archivo:** [`apps/frontend/src/screens/machines/machine-registration/steps/TechnicalSpecsStep.tsx`](file:///c:/MarkMed/Programming/FleetMan/FleetMan/apps/frontend/src/screens/machines/machine-registration/steps/TechnicalSpecsStep.tsx)

**Tareas:**
- [ ] **[Tarea 8]** Agregar sección "Programación de Uso" con selector visual de días:
  ```tsx
  import { DayOfWeek } from '@contracts';
  
  // TechnicalSpecsStep.tsx
  <div className="space-y-6">
    <h3 className="text-lg font-semibold text-foreground">
      Programación de Uso
    </h3>
    <p className="text-sm text-muted-foreground">
      Define cuántas horas por día opera la máquina y qué días de la semana.
      Esto se usa para calcular alertas de mantenimiento.
    </p>
    
    {/* Daily Hours */}
    <Controller
      control={control}
      name="usageSchedule.dailyHours"
      render={({ field: { onChange, onBlur, value } }) => (
        <InputField
          label="Horas diarias de operación"
          keyboardType="numeric"
          value={value?.toString() || ''}
          onChangeText={(text) => onChange(parseInt(text) || undefined)}
          onBlur={onBlur}
          placeholder="Ej: 8"
          helperText="Promedio de horas por día (1-24)"
          error={errors.usageSchedule?.dailyHours?.message}
        />
      )}
    />
    
    {/* Operating Days - Multi-select visual */}
    <Controller
      control={control}
      name="usageSchedule.operatingDays"
      render={({ field: { value, onChange } }) => {
        const dailyHours = watch('usageSchedule.dailyHours') || 0;
        const selectedDays = value || [];
        
        return (
          <div>
            <label className="text-sm font-medium text-foreground">
              Días de operación *
            </label>
            <p className="text-xs text-muted-foreground mb-3">
              Selecciona los días en que esta máquina opera
            </p>
            
            <div className="grid grid-cols-7 gap-2">
              {[
                { value: DayOfWeek.MON, label: 'L', fullName: 'Lunes' },
                { value: DayOfWeek.TUE, label: 'M', fullName: 'Martes' },
                { value: DayOfWeek.WED, label: 'X', fullName: 'Miércoles' },
                { value: DayOfWeek.THU, label: 'J', fullName: 'Jueves' },
                { value: DayOfWeek.FRI, label: 'V', fullName: 'Viernes' },
                { value: DayOfWeek.SAT, label: 'S', fullName: 'Sábado' },
                { value: DayOfWeek.SUN, label: 'D', fullName: 'Domingo' },
              ].map((day) => {
                const isSelected = selectedDays.includes(day.value);
                
                return (
                  <button
                    key={day.value}
                    type="button"
                    onClick={() => {
                      onChange(
                        isSelected
                          ? selectedDays.filter(d => d !== day.value)
                          : [...selectedDays, day.value]
                      );
                    }}
                    className={`
                      p-3 rounded-lg border-2 font-semibold text-sm
                      transition-all duration-200
                      ${isSelected
                        ? 'bg-primary text-primary-foreground border-primary shadow-md'
                        : 'bg-background border-border hover:border-primary/50'
                      }
                    `}
                    title={day.fullName}
                  >
                    {day.label}
                  </button>
                );
              })}
            </div>
            
            {/* Summary info */}
            {selectedDays.length > 0 && dailyHours > 0 && (
              <div className="mt-3 p-3 bg-info/10 rounded-md">
                <p className="text-sm text-info">
                  <strong>{selectedDays.length}</strong> día(s) seleccionado(s) 
                  • <strong>{selectedDays.length * dailyHours}</strong> horas/semana
                </p>
              </div>
            )}
            
            {errors.usageSchedule?.operatingDays && (
              <p className="text-sm text-destructive mt-1">
                {errors.usageSchedule.operatingDays.message}
              </p>
            )}
          </div>
        );
      }}
    />
  </div>
  ```
- [ ] **[Tarea 5]** Agregar campo "Asignar a":
  ```tsx
  <Controller
    control={control}
    name="assignedTo"
    render={({ field }) => (
      <InputField
        label="Asignar a"
        {...field}
        placeholder="Ej: Juan Pérez"
        helperText="Persona responsable de esta máquina"
      />
    )}
  />
  ```
- [ ] **[Tarea 7]** Verificar que `fuelTypes` array usa valores del enum `FUEL_TYPE`:
  - Ya están correctos en líneas 23-31
  - Asegurar que coinciden con backend enum
- [ ] **[NUEVA]** Agregar campo `machinePhotoUrl` (opcional):
  ```tsx
  <Controller
    control={control}
    name="machinePhotoUrl"
    render={({ field }) => (
      <InputField
        label="URL de foto (temporal)"
        type="url"
        {...field}
        placeholder="https://example.com/photo.jpg"
        helperText="Foto de la máquina (temporal hasta implementar upload)"
      />
    )}
  />
  ```

---

#### ✅ **3.4 Actualizar Machine Registration Form Types**
**Archivos:**
- `apps/frontend/src/types/machineRegistration.ts` (o donde esté definido)
- O usar directamente `MachineRegistrationData` de `@contracts`

**Tareas:**
- [ ] Importar `DayOfWeek` de contracts
- [ ] Verificar que `MachineRegistrationData` incluye:
  ```typescript
  import { DayOfWeek } from '@contracts';
  
  interface MachineRegistrationData {
    // ... campos existentes ...
    assignedTo?: string;
    usageSchedule?: {
      dailyHours: number;
      operatingDays: DayOfWeek[];
    };
    machinePhotoUrl?: string;
  }
  ```
- [ ] Si usa tipo local, actualizar
- [ ] Si usa de `@contracts`, asegurar que está sincronizado

---

#### ✅ **3.5 Actualizar Validation con React Hook Form**
**Archivos:**
- Donde se define el schema de validación (probablemente en wizard component o paso)

**Tareas:**
- [ ] Agregar validación Zod/Yup para `usageSchedule`:
  ```typescript
  import { DayOfWeek } from '@contracts';
  
  usageSchedule: z.object({
    dailyHours: z.number().int().min(1).max(24),
    operatingDays: z.array(z.nativeEnum(DayOfWeek))
      .min(1, 'Selecciona al menos un día')
      .max(7)
      .refine(
        (days) => new Set(days).size === days.length,
        'No se permiten días duplicados'
      )
  }).optional(),
  // O hacer requerid si consider que es crítico:
  // }).refine(...)
  ```
- [ ] Validación `assignedTo` (string simple, sin restricciones)
- [ ] Validación `machinePhotoUrl` (URL válida):
  ```typescript
  machinePhotoUrl: z.string().url().optional()
  ```

---

#### ✅ **3.6 Actualizar Machine Service (API calls)**
**Archivos:**
- `apps/frontend/src/services/machineService.ts`

**Tareas:**
- [ ] Verificar que `createMachine()` envía nuevos campos en payload
- [ ] Verificar que `updateMachine()` puede actualizar nuevos campos
- [ ] Asegurar que tipos TypeScript coinciden con backend DTOs
- [ ] Manejar errores de validación del backend

---

#### ✅ **3.7 Actualizar Machine Display Components**
**Objetivo:** Mostrar correctamente tipo y fuel type en español

**Archivos a modificar:**
- `apps/frontend/src/screens/machines/MachineDetailsScreen.tsx`
- `apps/frontend/src/components/machines/MachineCard.tsx` (si existe)
- Cualquier componente que muestre `machine.type` o `machine.technicalSpecs.fuelType`

**Tareas:**
- [ ] **[Tarea 6]** Reemplazar display de tipo:
  ```tsx
  // ANTES
  <span>{machine.type}</span>
  
  // DESPUÉS
  <span>{useMachineType(machine.type)}</span>
  ```
- [ ] Aplicar similar para `fuelType`:
  ```tsx
  <span>{useFuelType(machine.technicalSpecs.fuelType)}</span>
  ```
- [ ] Verificar en lista, detalle, cards, etc.

---

### **FASE 4: Testing & Validation**
**Estimación:** 1-1.5hs

#### ✅ **4.1 Testing Backend**
**Tareas:**
- [ ] Test POST /machines con nuevos campos usando Postman/Thunder Client
- [ ] Verificar que usageRate valida rangos correctamente (debería rechazar dailyHours=25)
- [ ] Verificar que fuelType acepta valores del enum (debería rechazar 'INVALID')
- [ ] Test Swagger UI para ver documentación actualizada
- [ ] Verificar que campos opcionales funcionan (enviar sin usageRate)

---

#### ✅ **4.2 Testing Frontend**
**Tareas:**
- [ ] Registrar máquina nueva con todos los campos
- [ ] Verificar que usageRate muestra validaciones en tiempo real
- [ ] Verificar que assignedTo se guarda correctamente
- [ ] Verificar que machinePhotoUrl valida URLs
- [ ] Verificar que tipo de máquina se muestra en español en lista/detalle
- [ ] Verificar que fuel type se muestra en español
- [ ] Test con valores edge case:
  - dailyHours = 1, 24 (límites válidos)
  - dailyHours = 0, 25 (límites inválidos)
  - weeklyDays = 1, 7 (límites válidos)
  - weeklyDays = 0, 8 (límites inválidos)

---

#### ✅ **4.3 Integration Testing**
**End-to-end flow:**
- [ ] Registrar máquina con usageRate: dailyHours=8, weeklyDays=5
- [ ] Verificar que backend calcula weeklyHours = 40
- [ ] Verificar que datos se persisten en MongoDB
- [ ] Editar máquina y cambiar usageRate
- [ ] Verificar que actualización funciona

---

## 📝 Checklist General

### **Backend:**
- [ ] Machine model actualizado con 3 campos nuevos
- [ ] MachineSchema actualizado
- [ ] DTOs actualizados con validaciones Zod
- [ ] Enum FUEL_TYPE sincronizado con frontend
- [ ] Use cases validan correctamente
- [ ] Swagger documentación actualizada
- [ ] Build exitoso sin errores TypeScript

### **Frontend:**
- [ ] TechnicalSpecsStep con 3 nuevas secciones
- [ ] Estado global para machine types
- [ ] Estado global para fuel types
- [ ] Hooks useMachineType() y useFuelType()
- [ ] Display components usan hooks (español)
- [ ] Validaciones React Hook Form
- [ ] Machine service envía nuevos campos
- [ ] Build exitoso sin errores

### **Testing:**
- [ ] POST /machines funciona con nuevos campos
- [ ] Validaciones de rango funcionan
- [ ] Enum validations funcionan
- [ ] Frontend muestra datos en español
- [ ] End-to-end flow completo

---

## 🎯 Orden de Implementación Recomendado

**Para máxima eficiencia, seguir este orden:**

1. **Backend primero (5-6hs):**
   - Domain models (30min)
   - Persistence schemas (1hs)
   - Contracts DTOs + FUEL_TYPE enum (1.5hs)
   - Repositories (30min)
   - Build & test (30min)
   - Use cases (1hs)
   - Controllers + Swagger (1hs)

2. **Frontend después (5-6hs):**
   - Estado global (machine types, fuel types) - 2hs
   - TechnicalSpecsStep UI updates - 2hs
   - Display components (usar hooks) - 1hs
   - Validations - 0.5hs
   - Service updates - 0.5hs

3. **Testing integrado (1-1.5hs):**
   - Backend tests
   - Frontend tests
   - End-to-end

**Total:** 11.5-13.5hs (dentro de estimación 12hs)

---

## 🚨 Puntos Críticos de Atención

1. **FUEL_TYPE Enum Sync** (Tarea 7):
   - **CRÍTICO:** Backend enum debe coincidir EXACTAMENTE con frontend
   - Ver valores en [`TechnicalSpecsStep.tsx:23-31`](file:///c:/MarkMed/Programming/FleetMan/FleetMan/apps/frontend/src/screens/machines/machine-registration/steps/TechnicalSpecsStep.tsx#L23-L31)
   - Actualizar en `apps/shared/contracts`

2. **UsageRate Validations** (Tarea 8):
   - Validar en 3 lugares: DTO Zod, VO domain, Mongoose schema
   - Consistencia crítica para alertas futuras

3. **Machine Type Display** (Tarea 6):
   - Buscar TODOS los lugares que muestran `machine.type`
   - Reemplazar con hook `useMachineType()`
   - No hardcodear labels

---

## 📚 Referencias

- **Sprint Planning:** [SprintsPlanning.md](file:///c:/MarkMed/Programming/FleetMan/FleetMan/docs/SprintsPlanning.md)
- **Análisis Original:** [Sprint8-Analysis-Replanning.md](file:///c:/MarkMed/Programming/FleetMan/FleetMan/docs/Sprint8-Analysis-Replanning.md)
- **WBS Task:** 3.2a Machine Registration Enhancement
- **Tareas agrupadas:** [5], [6], [7], [8], [NUEVA]

---

## ✅ Criterios de Aceptación

**La tarea está completa cuando:**

1. ✅ Backend acepta y persiste `assignedTo`, `usageRate`, `machinePhotoUrl`
2. ✅ Enum `FUEL_TYPE` sincronizado y validado correctamente
3. ✅ Frontend muestra tipo de máquina y fuel type en ESPAÑOL
4. ✅ Formulario de registro incluye 3 nuevos campos con validaciones
5. ✅ UsageRate valida rangos 1-24 y 1-7 correctamente
6. ✅ Swagger documentación refleja nuevos campos
7. ✅ End-to-end test exitoso: registrar → persistir → visualizar

---

**Estado actual:** 🔄 Pendiente de inicio  
**Próximo paso:** Comenzar con Fase 1.1 (Domain Models)
