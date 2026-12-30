# UsageSchedule - Ejemplos de Uso Futuro

Este archivo complementa `Task-3.2a-Machine-Registration-Enhancement.md` con ejemplos prácticos de cómo UsageSchedule se utilizará en features futuras.

---

## 🔄 **Uso en Programación de Mantenimientos (RF-010)**

### **Escenario Práctico:**

** Máquina:**
- `dailyHours = 12`
- `operatingDays = [MON, TUE, WED, THU]` (Lunes a Jueves)
- `weeklyHours = 48` (calculado: 12 * 4)

**Alerta de mantenimiento:**
- Programada para **500 horas de uso**
- Cronjob  diario acumula horas **solo los días seleccionados**

---

### **Implementación del Cronjob**

**backend/src/jobs/accumulateUsageHours.job.ts**

```typescript
import { CronJob } from 'cron';
import { DayOfWeek } from '@contracts';
import { container } from 'tsyringe';
import { MachineRepository } from '../infrastructure/persistence';
import { ReminderRepository } from '../infrastructure/persistence';
import { CreateMaintenanceAlertUseCase } from '../application/use-cases';

/**
 * Cronjob que se ejecuta diariamente a medianoche
 * Acumula horas de uso para máquinas que operan el día actual
 */
export const accumulateUsageHoursJob = new CronJob(
  '0 0 * * *', //  Todos los días a las 00:00
  async () => {
    console.log('[CRONJOB] Running daily usage accumulation...');
    
    const machineRepo = container.resolve(MachineRepository);
    const machines = await machineRepo.findAll();
    
    let accumulatedCount = 0;
    
    for (const machine of machines) {
      // Skip si no tiene usageSchedule configurado
      if (!machine.usageSchedule) {
        console.log(`[SKIP] Machine ${machine.id} - no usage schedule`);
        continue;
      }
      
      // ✅ Usar método del VO para verificar si hoy opera
      if (machine.usageSchedule.shouldAccumulateHoursToday()) {
        await machine.registrarHorasDeUso(machine.usageSchedule.dailyHours);
        accumulatedCount++;
        
        console.log(
          `[ACCUMULATED] Machine ${machine.id} - +${machine.usageSchedule.dailyHours}hs (total: ${machine.accumulatedHours}hs)`
        );
        
        // Verificar si alguna alerta debe dispararse
        await checkMaintenanceAlerts(machine);
      } else {
        console.log(`[SKIP] Machine ${machine.id} - not operating today`);
      }
    }
    
    console.log(`[CRONJOB] Completed. Accumulated hours for ${accumulatedCount} machines.`);
  }
);

/**
 * Verific si recordatorios alcanzaron threshold y crea alertas
 */
async function checkMaintenanceAlerts(machine: Machine): Promise<void> {
  const reminderRepo = container.resolve(ReminderRepository);
  const createAlertUseCase = container.resolve(CreateMaintenanceAlertUseCase);
  
  const activeReminders = await reminderRepo.findActiveByMachine(machine.id);
  
  for (const reminder of activeReminders) {
    // threshold alcanzado?
    if (machine.accumulatedHours >= reminder.hoursThreshold) {
      await createAlertUseCase.execute({
        machineId: machine.id,
        reminderId: reminder.id,
        type: 'MAINTENANCE_DUE',
        message: `Mantenimiento "${reminder.description}" vencido - ${machine.accumulatedHours}/${reminder.hoursThreshold}hs`
      });
      
      console.log(`[ALERT] Created for machine ${machine.id} - ${reminder.description}`);
    }
  }
}

// Registrar job en sistema
export function registerJobs() {
  accumulateUsageHoursJob.start();
  console.log('[JOBS] Daily usage accumulation job registered');
}
```

---

### **Cálculo de Fecha Estimada de Mantenimiento**

**Helpers para calcular cuándo se alcanzarán las horas objetivo:**

```typescript
// backend/src/domain/helpers/maintenanceCalculations.ts
import { Machine } from '../models/Machine';
import { Reminder } from '../models/Reminder';

/**
 * Calcula fecha estimada en que se alcanzará el threshold
 */
export function calculateMaintenanceDueDate(
  machine: Machine,
  reminder: Reminder
): Date | null {
  if (!machine.usageSchedule) return null;
  
  const currentHours = machine.accumulatedHours || 0;
  const targetHours = reminder.hoursThreshold;
  const hoursRemaining = targetHours - currentHours;
  
  // Ya vencido?
  if (hoursRemaining <= 0) {
    return new Date(); // Vencido ahora
  }
  
  // Cálculo de semanas necesarias
  const weeksNeeded = Math.ceil(
    hoursRemaining / machine.usageSchedule.weeklyHours
  );
  
  // Fecha aproximada: hoy + (weeksNeeded * 7) días
  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + (weeksNeeded * 7));
  
  return dueDate;
}

/**
 * Calcula progreso % hacia el threshold
 */
export function calculateMaintenanceProgress(
  machine: Machine,
  reminder: Reminder
): number {
  const currentHours = machine.accumulatedHours || 0;
  const targetHours = reminder.hoursThreshold;
  
  const progress = (currentHours / targetHours) * 100;
  return Math.min(progress, 100); // Cap at 100%
}

/**
 * Ejemplo de uso:
 * 
 * Máquina con:
 * - dailyHours = 12
 * - operatingDays = [MON, TUE, WED, THU]
 * - weeklyHours = 48
 * - accumulatedHours = 0
 * 
 * Reminder con:
 * - hoursThreshold = 500
 * 
 * Cálculo:
 * - hoursRemaining = 500 - 0 = 500
 * - weeksNeeded = ceil(500 / 48) = ceil(10.4) = 11 semanas
 * - dueDate = today + (11 * 7) = today + 77 días ≈ 2.5 meses
 */
```

---

### **Endpoint API para Estimaciones**

**backend/src/interfaces/http/controllers/MaintenanceController.ts**

```typescript
import { Request, Response } from 'express';
import { container } from 'tsyringe';
import { MachineRepository, ReminderRepository } from '../../../infrastructure';
import { calculateMaintenanceDueDate, calculateMaintenanceProgress } from '../../../domain/helpers';

export class MaintenanceController {
  /**
   * GET /api/machines/:id/maintenance-forecast
   * Obtiene predicciones de mantenimiento
   */
  async getForecast(req: Request, res: Response) {
    const { id } = req.params;
    
    const machineRepo = container.resolve(MachineRepository);
    const reminderRepo = container.resolve(ReminderRepository);
    
    const machine = await machineRepo.findById(id);
    if (!machine) {
      return res.status(404).json({ error: 'Machine not found' });
    }
    
    if (!machine.usageSchedule) {
      return res.status(400).json({
        error: 'Machine has no usage schedule configured'
      });
    }
    
    const reminders = await reminderRepo.findActiveByMachine(id);
    
    const forecasts = reminders.map(reminder => ({
      reminderId: reminder.id,
      description: reminder.description,
      currentHours: machine.accumulatedHours,
      targetHours: reminder.hoursThreshold,
      progress: calculateMaintenanceProgress(machine, reminder),
      estimatedDueDate: calculateMaintenanceDueDate(machine, reminder),
      weeklyAccumulation: machine.usageSchedule.weeklyHours,
      daysPerWeek: machine.usageSchedule.daysPerWeek
    }));
    
    res.json({
      machine: {
        id: machine.id,
        name: machine.name,
        usageSchedule: {
          dailyHours: machine.usageSchedule.dailyHours,
          operatingDays: machine.usageSchedule.operatingDays,
          weeklyHours: machine.usageSchedule.weeklyHours
        }
      },
      forecasts
    });
  }
}
```

**Respuesta ejemplo:**
```json
{
  "machine": {
    "id": "507f1f77bcf86cd799439011",
    "name": "Excavadora CAT 320",
    "usageSchedule": {
      "dailyHours": 12,
      "operatingDays": ["MON", "TUE", "WED", "THU"],
      "weeklyHours": 48
    }
  },
  "forecasts": [
    {
      "reminderId": "507f1f77bcf86cd799439022",
      "description": "Cambio de aceite",
      "currentHours": 420,
      "targetHours": 500,
      "progress": 84,
      "estimatedDueDate": "2025-02-15T00:00:00.000Z",
      "weeklyAccumulation": 48,
      "daysPerWeek": 4
    }
  ]
}
```

---

## 📊 **Frontend - Visualización de Predicciones**

**Component para mostrar próximos mantenimientos:**

```tsx
// apps/frontend/src/components/machines/MaintenanceForecast.tsx
import { useQuery } from '@tanstack/react-query';
import { machineService } from '../../services';

interface MaintenanceForecastProps {
  machineId: string;
}

export function MaintenanceForecast({ machineId }: MaintenanceForecastProps) {
  const { data, isLoading } = useQuery({
    queryKey: ['maintenance-forecast', machineId],
    queryFn: () => machineService.getMaintenanceForecast(machineId)
  });
  
  if (isLoading) return <div>Cargando pronóstico...</div>;
  if (!data) return null;
  
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold">Próximos Mantenimientos</h3>
      
      {/* Info de operación */}
      <div className="p-4 bg-muted rounded-md">
        <p className="text-sm">
          Operación: <strong>{data.machine.usageSchedule.dailyHours}hs/día</strong>
          {' '}× <strong>{data.machine.usageSchedule.daysPerWeek}</strong> días/semana
          {' '}= <strong>{data.machine.usageSchedule.weeklyHours}hs/semana</strong>
        </p>
      </div>
      
      {/* Lista de mantenimientos */}
      {data.forecasts.map((forecast) => (
        <div
          key={forecast.reminderId}
          className="p-4 border rounded-lg"
        >
          <div className="flex justify-between items-start mb-2">
            <h4 className="font-medium">{forecast.description}</h4>
            <span className={`text-sm px-2 py-1 rounded ${
              forecast.progress >= 90 ? 'bg-destructive/20 text-destructive' :
              forecast.progress >= 75 ? 'bg-warning/20 text-warning' :
              'bg-success/20 text-success'
            }`}>
              {forecast.progress}%
            </span>
          </div>
          
          {/* Progress bar */}
          <div className="w-full bg-muted rounded-full h-2 mb-2">
            <div
              className={`h-2 rounded-full transition-all ${
                forecast.progress >= 90 ? 'bg-destructive' :
                forecast.progress >= 75 ? 'bg-warning' :
                'bg-primary'
              }`}
              style={{ width: `${forecast.progress}%` }}
            />
          </div>
          
          <div className="grid grid-cols-2 gap-2 text-sm text-muted-foreground">
            <div>
              <span className="font-medium">Horas:</span>{' '}
              {forecast.currentHours} / {forecast.targetHours}
            </div>
            <div>
              <span className="font-medium">Fecha estimada:</span>{' '}
              {new Date(forecast.estimatedDueDate).toLocaleDateString('es-AR')}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
```

---

## ✅ **Beneficios del Modelo UsageSchedule**

| Ventaja | Descripción |
|---------|-------------|
| **Precisión cronjobs** | Cronjob sabe exactamente QUÉ días acumular horas |
| **Cálculos precisos** | Estimaciones de mantenimiento basadas en días reales de operación |
| **Extensible** | Fácil agregar festivos, excepciones, turnos múltiples |
| **UX superior** | Usuario selecciona días visualmente, ve cálculo en tiempo real |
| **Validaciones robustas** | No duplicados, al menos 1 día, enum type-safe |
| **Testing sencillo** | Fácil mockear días específicos para tests |

---

**Documento de referencia:** [Task-3.2a-Machine-Registration-Enhancement.md](file:///c:/MarkMed/Programming/FleetMan/FleetMan/docs/Task-3.2a-Machine-Registration-Enhancement.md)
