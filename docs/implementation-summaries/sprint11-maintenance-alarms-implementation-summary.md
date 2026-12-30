# Sprint #11 - Maintenance Alarms Implementation Summary

**Fecha:** Enero 1, 2026  
**Branch:** maintenance-alarms-feature  
**Estado:** ✅ Implementación base completada

---

## 📋 Resumen Ejecutivo

Se implementó exitosamente el sistema de **Alarmas de Mantenimiento** como subdocumentos embebidos en Machine, siguiendo el patrón establecido de QuickChecks y MachineEvents. El sistema permite:

- ✅ Programar alarmas basadas en horas acumuladas de uso
- ✅ Tracking automático de disparos (lastTriggeredAt, lastTriggeredHours, timesTriggered)
- ✅ CRUD completo con soft delete (isActive)
- ✅ Soporte para partes relacionadas (relatedParts[])
- ✅ Preparado para integración con cronjob (triggerMaintenanceAlarm method)

---

## 🎯 Decisiones de Diseño

### Nombre Final: `MaintenanceAlarm` ✅

**Razón:** Transmite acción activa con trigger automático, diferenciándose de:
- ❌ **Reminder**: Pasivo, solo "recuerda"
- ❌ **Alert**: Genérico, ambiguo
- ✅ **Alarm**: Condición + Acción automática

### Patrón: Subdocumento Embebido

**Ubicación:** `Machine.maintenanceAlarms[]`

**Ventajas:**
- ✅ Atomicidad (CRUD en una transacción)
- ✅ Sin JOINs (performance)
- ✅ No hay registros huérfanos
- ✅ Consistente con quickChecks[] y eventsHistory[]

---

## 📦 Archivos Modificados/Creados

### Domain Layer

**Modificados:**
1. [`packages/domain/src/models/interfaces.ts`](../packages/domain/src/models/interfaces.ts)
   - ✅ Eliminado: `IMaintenanceReminder` (obsoleto)
   - ✅ Creado: `IMaintenanceAlarm` (L212-240)
   - ✅ Actualizado: `IMachine.maintenanceAlarms?: readonly IMaintenanceAlarm[]` (L146)

2. [`packages/domain/src/index.ts`](../packages/domain/src/index.ts)
   - ✅ Export cambiado: `IMaintenanceReminder` → `IMaintenanceAlarm` (L47)

3. [`packages/domain/src/ports/machine.repository.ts`](../packages/domain/src/ports/machine.repository.ts)
   - ✅ Import agregado: `IMaintenanceAlarm` (L7)
   - ✅ Métodos agregados (L175-245):
     - `addMaintenanceAlarm()`
     - `getMaintenanceAlarms()`
     - `updateMaintenanceAlarm()`
     - `deleteMaintenanceAlarm()`
     - `triggerMaintenanceAlarm()` (uso interno cronjob)

### Persistence Layer

**Modificados:**
1. [`packages/persistence/src/models/machine.model.ts`](../packages/persistence/src/models/machine.model.ts)
   - ✅ Schema agregado: `maintenanceAlarms[]` subdocument array (L290-349)
   - Campos: title, description, relatedParts, intervalHours, isActive, createdBy, tracking fields

2. [`packages/persistence/src/repositories/machine.repository.ts`](../packages/persistence/src/repositories/machine.repository.ts)
   - ✅ Import agregado: `IMaintenanceAlarm` (L13)
   - ✅ Métodos implementados (L760-920):
     - `addMaintenanceAlarm()` - Patrón $push
     - `getMaintenanceAlarms()` - Con filtro onlyActive
     - `updateMaintenanceAlarm()` - arrayFilters
     - `deleteMaintenanceAlarm()` - Soft delete (isActive: false)
     - `triggerMaintenanceAlarm()` - Actualiza tracking fields

### Contracts Layer

**Creados:**
1. [`packages/contracts/src/maintenance-alarm.contract.ts`](../packages/contracts/src/maintenance-alarm.contract.ts) (NUEVO)
   - ✅ `MaintenanceAlarmSchema` - Lectura/respuesta
   - ✅ `CreateMaintenanceAlarmRequestSchema` - Validaciones POST
   - ✅ `UpdateMaintenanceAlarmRequestSchema` - Validaciones PATCH
   - ✅ `GetMaintenanceAlarmsQuerySchema` - Query params
   - ✅ `GetMaintenanceAlarmsResponseSchema` - Response formato

**Modificados:**
2. [`packages/contracts/src/index.ts`](../packages/contracts/src/index.ts)
   - ✅ Export agregado: `maintenance-alarm.contract` (L24)

---

## 🔧 Estructura de Datos Implementada

```typescript
interface IMaintenanceAlarm {
  // Core fields
  readonly id: string;
  readonly title: string;                 // "Cambiar filtros de aceite y aire"
  readonly description?: string;          // Detalles opcionales
  readonly relatedParts: readonly string[]; // ["Filtro de Aceite", "Filtro de Aire"]
  readonly intervalHours: number;         // Cada cuántas horas alertar
  
  // Control fields
  readonly isActive: boolean;             // Soft delete flag
  readonly createdBy: string;             // userId (trazabilidad)
  readonly createdAt: Date;
  
  // Tracking fields (actualizados por cronjob)
  readonly lastTriggeredAt?: Date;        // Última vez disparada
  readonly lastTriggeredHours?: number;   // operatingHours cuando se disparó
  readonly timesTriggered: number;        // Contador
}
```

### Ejemplo Real

```typescript
machine.maintenanceAlarms = [
  {
    id: "677fd4e8b3c1a4567890abcd",
    title: "Cambiar filtros de aceite y aire",
    description: "Inspeccionar filtros. Si están sucios, reemplazar.",
    relatedParts: ["Filtro de Aceite", "Filtro de Aire", "Conductos"],
    intervalHours: 300,
    isActive: true,
    createdBy: "user_xyz123",
    createdAt: "2026-01-01T00:00:00.000Z",
    lastTriggeredAt: "2025-12-15T18:00:00.000Z",
    lastTriggeredHours: 600,
    timesTriggered: 2
  }
]
```

---

## 🔄 Lógica de Trigger (para implementar en cronjob)

```typescript
// Condición de disparo
if (machine.specs.operatingHours >= (alarm.lastTriggeredHours || 0) + alarm.intervalHours) {
  // Disparar alarma
}

// Ejemplo:
// lastTriggeredHours: 600, intervalHours: 300, operatingHours actual: 920
// 920 >= 600 + 300 → 920 >= 900 → TRUE → Disparar
```

**Flujo del cronjob (Sprint #11 continuación):**
1. Incrementar `machine.specs.operatingHours` según `usageSchedule.dailyHours`
2. Por cada `maintenanceAlarm` activa:
   - Verificar condición
   - Si cumple: Crear MachineEvent + Notification + triggerMaintenanceAlarm()

---

## 📝 Validaciones Implementadas

### Mongoose Schema
- `title`: required, maxlength: 100
- `description`: optional, maxlength: 500
- `relatedParts`: array de strings no vacíos
- `intervalHours`: required, min: 1
- `isActive`: required, default: true
- `timesTriggered`: required, default: 0, min: 0

### Zod Contracts
- `title`: min 1, max 100, trim
- `description`: max 500, trim, optional
- `relatedParts`: array max 50 items, cada string min 1
- `intervalHours`: int, min 1, max 50000 (~5.7 años @ 24h/día)
- `isActive`: boolean opcional (solo en update)

---

## 🚨 Consideraciones Importantes

### Límite de intervalHours
- **Mínimo:** 1 hora
- **Máximo:** 50,000 horas (~5.7 años @ 24h/día)
- **Razón:** Límite razonable para MVP, ajustable según caso de uso

### relatedParts como strings simples
- **Actual:** Array de strings libres
- **Post-MVP:** Podría evolucionar a IDs de SparePart entity si se implementa catálogo

### Método triggerMaintenanceAlarm()
- **Uso:** Solo cronjob interno
- **No exponer:** En API REST (no hay endpoint público)
- **Propósito:** Actualizar tracking fields atómicamente

### Soft Delete
- `deleteMaintenanceAlarm()` marca `isActive: false`
- **Razón:** Mantener audit trail completo
- **Recuperación:** `updateMaintenanceAlarm(id, { isActive: true })`

---

## ✅ Testing Checklist

- [ ] Crear máquina con `operatingHours: 0`
- [ ] Agregar alarma con `intervalHours: 300`
- [ ] Verificar alarma creada con ID único
- [ ] Listar alarmas (total: 1, activeCount: 1)
- [ ] Actualizar alarma (cambiar title, description, intervalHours)
- [ ] Filtrar solo activas (`onlyActive: true`)
- [ ] Soft delete alarma (`isActive: false`)
- [ ] Listar alarmas (total: 1, activeCount: 0)
- [ ] Simular trigger: `triggerMaintenanceAlarm()`
- [ ] Verificar tracking fields actualizados

---

## 🔮 Características POST-MVP Comentadas

### En IMaintenanceAlarm
```typescript
// readonly priority?: 'LOW' | 'MEDIUM' | 'HIGH'; // Priorización visual
// readonly notifyBefore?: number; // Alertar X horas antes de cumplirse intervalo
// readonly autoResetOnComplete?: boolean; // Reset automático vs manual
// readonly assignedTo?: string; // Responsable específico de atender alarma
// readonly estimatedDuration?: number; // Duración estimada de mantenimiento (para planificación)
```

### Métodos Repository Comentados
```typescript
// TODO: getUpcomingAlarms(machineId, hoursThreshold)
// Razón: Dashboard preventivo - mostrar alarmas próximas a dispararse

// TODO: resetMaintenanceAlarm(machineId, alarmId)
// Razón: Usuario completa mantenimiento → resetear lastTriggeredHours manualmente
```

### Optimizaciones Performance
```typescript
// TODO: Agregar índice compuesto para queries del cronjob
machineSchema.index({ 
  'maintenanceAlarms.isActive': 1, 
  'specs.operatingHours': 1 
});
```

---

## 📊 Compilación Exitosa

```bash
✅ @packages/domain - Build success
✅ @packages/contracts - Build success
✅ @packages/persistence - Build success
✅ @packages/shared - Build success
✅ @packages/infra - Build success
✅ apps/backend - Build success
✅ apps/frontend - Build success
```

**Warnings:** Solo package.json config de tsup (no afectan funcionalidad)

---

## 🎯 Próximos Pasos (Sprint #11 continuación)

1. **Use Cases Backend:**
   - CreateMaintenanceAlarmUseCase
   - GetMaintenanceAlarmsUseCase
   - UpdateMaintenanceAlarmUseCase
   - DeleteMaintenanceAlarmUseCase
   - UpdateMachinesOperatingHoursUseCase (cronjob)
   - CheckMaintenanceAlarmsUseCase (cronjob)

2. **Controllers & Routes:**
   - POST `/api/machines/:machineId/maintenance-alarms`
   - GET `/api/machines/:machineId/maintenance-alarms?onlyActive=true`
   - PATCH `/api/machines/:machineId/maintenance-alarms/:alarmId`
   - DELETE `/api/machines/:machineId/maintenance-alarms/:alarmId`

3. **Cronjob Scheduler:**
   - Setup node-cron
   - Orquestación secuencial (update hours → check alarms)
   - Logging estructurado

4. **Frontend UI:**
   - MaintenanceAlarmsListScreen
   - AlarmCard component
   - CreateEditAlarmScreen (React Hook Form + Zod)
   - AlarmDetailModal

5. **Frontend Integration:**
   - maintenanceAlarmService.ts
   - TanStack Query hooks (useMachineAlarms, useCreateAlarm, etc.)

---

## 🔗 Referencias

- [WBS Sprint #11](./WBS.md#4.1a-maintenancealarm---domain--contracts--persistence)
- [Machine Events Implementation](./implementation-summaries/machine-events-implementation-plan.md)
- [QuickCheck Implementation](./implementation-summaries/quickcheck-backend-implementation-summary.md)
- [Architecture Pattern](./architecture/dry-ssot-pattern.md)

---

**Autor:** GitHub Copilot  
**Revisión:** Pendiente (Mark)  
**Status:** ✅ Lista para revisión y merge a develop
