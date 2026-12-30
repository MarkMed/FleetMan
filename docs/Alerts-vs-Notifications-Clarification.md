# Alertas vs Notificaciones - Clarificación Conceptual

**Fecha:** 10 de Diciembre de 2025  
**Propósito:** Documentar la diferencia entre el sistema de Alertas (tareas 5.x) y el Centro de Notificaciones (tareas 8.x)

---

## 🎯 Problema Identificado

Existe confusión sobre la diferencia entre:
- **Tarea 5.2:** "Generación + persistencia de alertas"
- **Categoría 8:** "Centro de Notificaciones"

Ambas parecen cumplir roles similares, pero en realidad son conceptos diferentes que trabajan juntos.

---

## 📊 Conceptos Diferenciados

### **Alertas (Categoría 5.x)**
**Responsabilidad:** Sistema de **generación automática** de avisos basados en reglas de negocio.

**Características:**
- Generadas por el **sistema automáticamente** (cronjobs, triggers)
- Basadas en **lógica de negocio** (ej: "han pasado X horas de uso", "fecha vencida")
- Orientadas a **eventos de mantenimiento**
- **Backend-heavy**
- Dominio: `Alert`

### **Notificaciones (Categoría 8.x)**
**Responsabilidad:** **Bandeja centralizada** para que el usuario vea avisos de múltiples fuentes.

**Características:**
- Recibe eventos de **múltiples orígenes** (alertas, eventos manuales, QuickCheck, mensajes)
- Orientadas a **comunicación con el usuario**
- **Frontend-focused** (UI de bandeja/inbox)
- Dominio: `Notification`

---

## 🔄 Flujo Completo End-to-End

```
┌──────────────────────────────────────────────────────────────────┐
│                    FLUJO ALERTAS → NOTIFICACIONES                 │
└──────────────────────────────────────────────────────────────────┘

1. TRIGGER (Tarea 5.1 - Scheduler)
   │
   └─> CronJob ejecuta cada 24h
       └─> Revisa recordatorios de mantenimiento activos
   
2. GENERACIÓN DE ALERTA (Tarea 5.2 - Alert Engine)
   │
   └─> Para cada reminder:
       ├─ Calcula horas acumuladas de uso (usando UsageRate)
       ├─ Compara con threshold del reminder
       └─ Si threshold alcanzado:
           └─> Crea entidad Alert {
                 machineId,
                 reminderId,
                 type: 'MAINTENANCE_DUE',
                 message: "Mantenimiento preventivo vencido",
                 status: 'PENDING'
               }
           └─> Persiste en DB (colección alerts)

3. EMISIÓN A NOTIFICACIONES (Tarea 5.3 - Hook)
   │
   └─> Hook escucha creación de Alert
       └─> Automáticamente crea Notification {
             userId: machine.ownerId,
             source: 'MAINTENANCE_ALERT',
             title: "Mantenimiento pendiente",
             message: alert.message,
             relatedEntityId: alert.machineId,
             metadata: { alertId: alert._id }
           }
       └─> Persiste en DB (colección notifications)

4. CENTRO DE NOTIFICACIONES (Tareas 8.1, 8.2 - UI)
   │
   └─> Usuario abre NotificationCenter component
       └─> Fetch notifications no leídas
           └─> Renderiza lista:
               ├─ "Mantenimiento pendiente - Excavadora #3" [ALERT]
               ├─ "QuickCheck fallido - Grúa #7" [QUICKCHECK]
               └─ "Nuevo mensaje de Distribuidor XYZ" [MESSAGE]
       └─> Usuario marca como leída
           └─> Update notification.read = true
```

---

## 📋 Modelos de Datos

### **Alert (Dominio de Alertas - 5.x)**

```typescript
interface Alert {
  _id: ObjectId;
  machineId: ObjectId;           // Máquina relacionada
  reminderId: ObjectId;          // Reminder que generó esta alerta
  type: AlertType;               // 'MAINTENANCE_DUE' | 'MAINTENANCE_OVERDUE'
  dueDate: Date;                 // Fecha/hora calculada
  message: string;               // "Mantenimiento preventivo vencido"
  status: AlertStatus;           // 'PENDING' | 'SENT' | 'DISMISSED'
  createdAt: Date;
  sentAt?: Date;
}

type AlertType = 
  | 'MAINTENANCE_DUE'           // Mantenimiento próximo a vencer
  | 'MAINTENANCE_OVERDUE';      // Mantenimiento ya vencido

type AlertStatus = 
  | 'PENDING'                   // Generada, esperando procesamiento
  | 'SENT'                      // Ya convertida a notificación
  | 'DISMISSED';                // Descartada (ej: mantenimiento se hizo)
```

**Responsabilidad de Alert:**
- Representa un **evento del sistema** que requiere atención
- Se genera **automáticamente** basado en reglas
- NO es vista directamente por el usuario (es un modelo interno)

---

### **Notification (Dominio de Notificaciones - 8.x)**

```typescript
interface Notification {
  _id: ObjectId;
  userId: ObjectId;              // Dueño de la notificación (quien la recibe)
  source: NotificationSource;    // Origen de la notificación
  title: string;                 // "Mantenimiento pendiente"
  message: string;               // Texto descriptivo
  read: boolean;                 // Usuario la leyó?
  dismissed: boolean;            // Usuario la descartó?
  relatedEntityType: string;     // 'MACHINE' | 'REMINDER' | 'EVENT'
  relatedEntityId: ObjectId;     // ID de la entidad relacionada
  metadata: Record<string, any>; // Datos adicionales (ej: alertId)
  createdAt: Date;
  readAt?: Date;
  dismissedAt?: Date;
}

type NotificationSource = 
  | 'MAINTENANCE_ALERT'         // Originada por 5.2 (Alert Engine)
  | 'MAINTENANCE_EVENT'         // Registro manual de evento (4.2)
  | 'QUICKCHECK_FAILED'         // QuickCheck con resultado FAIL (6.5)
  | 'MESSAGE'                   // Mensaje de otro usuario (9.3)
  | 'SYSTEM';                   // Avisos internos del sistema
```

**Responsabilidad de Notification:**
- Representa un **mensaje para el usuario** en su bandeja
- **Multi-source:** puede originarse de alertas, eventos, QuickChecks, mensajes
- Sí es vista directamente por el usuario (UI de bandeja)

---

## 🔧 Desglose Técnico por Tarea

### **5.1 - Scheduler (agenda/node-cron)**

**¿Qué hace?**  
Job runner que ejecuta verificaciones periódicas.

**¿Para qué?**  
Disparar la lógica de generación de alertas automáticamente.

**Tecnología:**  
`node-cron` o `agenda` para scheduling de tareas

**Ejemplo:**
```typescript
// Ejecuta cada 24h
cron.schedule('0 0 * * *', async () => {
  await generateMaintenanceAlertsUseCase.execute();
});
```

---

### **5.2 - Alert Engine - Generación automática**

**¿Qué hace?**  
Implementa la lógica de negocio para generar alertas cuando se cumplen condiciones.

**¿Para qué?**  
Crear registros de `Alert` que representen eventos que requieren atención.

**Scope técnico:**
- Modelo `Alert` (domain + schema Mongoose)
- Repository `IAlertRepository`
- Use Case `GenerateMaintenanceAlertsUseCase`
  - Itera sobre recordatorios activos
  - Calcula horas acumuladas (usando `Machine.usageRate`)
  - Compara con threshold del reminder
  - Crea `Alert` si threshold alcanzado
- **NO incluye** UI ni bandeja de usuario

**Ejemplo:**
```typescript
class GenerateMaintenanceAlertsUseCase {
  async execute(): Promise<void> {
    const activeReminders = await this.reminderRepo.findActive();
    
    for (const reminder of activeReminders) {
      const machine = await this.machineRepo.findById(reminder.machineId);
      const accumulatedHours = this.calculateAccumulatedHours(machine, reminder);
      
      if (accumulatedHours >= reminder.hoursThreshold) {
        const alert = Alert.create({
          machineId: machine.id,
          reminderId: reminder.id,
          type: 'MAINTENANCE_DUE',
          message: `Mantenimiento "${reminder.description}" vencido`,
          status: 'PENDING'
        });
        
        await this.alertRepo.save(alert);
      }
    }
  }
}
```

---

### **5.3 - Hook a Centro de Notificaciones**

**¿Qué hace?**  
Integration layer que escucha cuando se crea una `Alert` y automáticamente crea una `Notification`.

**¿Para qué?**  
Hacer que las alertas generadas sean visibles para el usuario en su bandeja.

**Scope técnico:**
- Event listener o direct call
- Mapper `Alert` → `Notification`
- Llamada a `NotificationService.create()`

**Ejemplo:**
```typescript
class GenerateMaintenanceAlertsUseCase {
  async execute(): Promise<void> {
    // ... generación de alert ...
    
    const alert = await this.alertRepo.save(alertData);
    
    // 🔗 HOOK A NOTIFICACIONES
    await this.notificationService.createFromAlert({
      userId: machine.ownerId,
      source: 'MAINTENANCE_ALERT',
      title: 'Mantenimiento pendiente',
      message: alert.message,
      relatedEntityId: alert.machineId,
      relatedEntityType: 'MACHINE',
      metadata: { 
        alertId: alert._id,
        reminderId: alert.reminderId 
      }
    });
  }
}
```

---

### **8.1 - Notification Inbox - Backend + Model**

**¿Qué hace?**  
Sistema backend completo para gestionar notificaciones multi-source.

**¿Para qué?**  
Centralizar TODAS las notificaciones (alertas, eventos, QuickCheck, mensajes) en un solo lugar.

**Scope técnico:**
- Modelo `Notification` (domain + schema Mongoose)
- Repository `INotificationRepository`
- Use Cases:
  - `GetUserNotificationsUseCase` (con filtros, paginación)
  - `MarkNotificationAsReadUseCase`
  - `DismissNotificationUseCase`
  - `CreateNotificationUseCase` (llamado desde múltiples dominios)
- Controllers + Routes (`GET /api/notifications`, `PATCH /api/notifications/:id/read`)

**Ejemplo:**
```typescript
class NotificationService {
  // Llamado desde 5.3 (alertas)
  async createFromAlert(data: CreateFromAlertDTO) {
    const notification = Notification.create({
      userId: data.userId,
      source: 'MAINTENANCE_ALERT',
      title: data.title,
      message: data.message,
      relatedEntityId: data.relatedEntityId,
      metadata: data.metadata,
      read: false,
      dismissed: false
    });
    
    return this.notificationRepo.save(notification);
  }
  
  // Llamado desde 6.5 (QuickCheck fallido)
  async createFromQuickCheck(data: CreateFromQuickCheckDTO) {
    // Similar...
  }
  
  // Llamado desde 4.2 (evento manual)
  async createFromEvent(data: CreateFromEventDTO) {
    // Similar...
  }
}
```

---

### **8.2 - Notification Center UI**

**¿Qué hace?**  
Interfaz de usuario para que el usuario vea y gestione sus notificaciones.

**¿Para qué?**  
Proporcionar una bandeja/inbox estilo email donde el usuario ve todos sus avisos.

**Scope técnico:**
- Component `NotificationCenter` (dropdown o página)
- Component `NotificationItem` (renderiza cada notificación)
- ViewModel `useNotifications` (fetch, mark as read, dismiss)
- Filtros por source, read/unread
- Paginación
- Indicador de unread count en navbar

**Ejemplo UI:**
```tsx
function NotificationCenter() {
  const { notifications, markAsRead, dismiss } = useNotifications();
  
  return (
    <div className="notification-panel">
      <h2>Notificaciones ({notifications.unreadCount})</h2>
      
      <FilterBar />
      
      <div className="notifications-list">
        {notifications.items.map(notif => (
          <NotificationItem
            key={notif.id}
            notification={notif}
            onRead={() => markAsRead(notif.id)}
            onDismiss={() => dismiss(notif.id)}
          />
        ))}
      </div>
    </div>
  );
}
```

---

## 📊 Tabla Resumen: Alertas vs Notificaciones

| Aspecto | **Alertas (5.x)** | **Notificaciones (8.x)** |
|---------|-------------------|--------------------------|
| **Propósito** | Disparador automático de eventos | Bandeja/inbox para el usuario |
| **Generación** | Sistema automático (cronjobs, reglas) | Múltiples fuentes (alertas, eventos, QC, mensajes) |
| **Modelo de datos** | `Alert` {machineId, reminderId, type, status} | `Notification` {userId, source, message, read} |
| **Alcance** | Backend + lógica de negocio | Backend + Frontend (UI bandeja) |
| **RF relacionado** | RF-010 (Alertas de mantenimiento) | RF-016 (Centro de notificaciones) |
| **Usuario lo ve?** | ❌ No (modelo interno) | ✅ Sí (UI de bandeja) |
| **Ejemplo** | "Sistema detecta: Mantenimiento vencido" | "Usuario ve: 'Mantenimiento pendiente - Excavadora #3'" |
| **Fuentes** | 1 fuente (recordatorios de mantenimiento) | N fuentes (alertas, eventos, QC, mensajes) |
| **Complejidad** | Media (lógica de cálculo compleja) | Media (multi-source, UI interactiva) |

---

## 🔗 Relación entre Dominios

```
┌────────────────────────────────────────────────────────────┐
│                    ARQUITECTURA COMPLETA                    │
└────────────────────────────────────────────────────────────┘

DOMINIO ALERTAS (5.x)                DOMINIO NOTIFICACIONES (8.x)
─────────────────────                ───────────────────────────

[Scheduler 5.1]                      [NotificationCenter UI 8.2]
        │                                       ▲
        ▼                                       │
[Alert Engine 5.2]                              │
        │                                       │
        ├─> Crea Alert                          │
        │                                       │
        └─> [Hook 5.3] ──────────> [Notification Service 8.1]
                                            ▲
                                            │
                                    ┌───────┼───────┐
                                    │       │       │
                            [QuickCheck  Events  Messages]
                               6.5      4.2      9.3
```

**Flujo de datos:**
1. **Alertas genera** → Hook convierte → **Notificaciones recibe**
2. **Eventos genera** → Direct call → **Notificaciones recibe**
3. **QuickCheck genera** → Direct call → **Notificaciones recibe**
4. **Mensajes genera** → Direct call → **Notificaciones recibe**

---

## ✅ Decisiones de Implementación

### **¿Por qué dos modelos separados (Alert + Notification)?**

**Ventajas:**
1. **Separación de responsabilidades (SRP)**
   - Alerts: Lógica de negocio compleja (cálculo de horas, thresholds)
   - Notifications: Presentación simple para usuario

2. **Extensibilidad**
   - Podemos agregar nuevas fuentes de notificaciones sin tocar sistema de alertas
   - Podemos cambiar lógica de alertas sin afectar bandeja de usuario

3. **Escalabilidad**
   - Alerts puede tener lógica pesada (cálculos, cronjobs)
   - Notifications es lightweight (solo persistencia + queries)

4. **Auditoría**
   - Mantenemos historial de alerts generadas (aunque usuario las marque como leídas)
   - Podemos saber "cuántas alertas generó el sistema" vs "cuántas notificaciones vio el usuario"

**Desventaja:**
- Más complejidad inicial (dos modelos en vez de uno)

**Decisión:** ✅ Vale la pena por los beneficios a largo plazo

---

## 📝 Propuesta de Refinamiento en WBS

### **Antes (ambiguo):**
```
5.2 Generación + persistencia de alertas
    Creación, estados y trazabilidad de alertas.
```

### **Después (claro):**
```
5.2 Alert Engine - Generación automática
    Backend: Lógica de negocio para generar alertas cuando recordatorios 
    alcanzan threshold de horas/fecha. Modelo Alert con estados. Persistencia. 
    Cálculo usage-based vs calendar-based. NO incluye UI ni bandeja de usuario.
```

---

### **Antes (ambiguo):**
```
8.1 Modelo + bandeja
    Entidad notificación, estados (leída/no) y fuentes (alertas, eventos, QC).
```

### **Después (claro):**
```
8.1 Notification Inbox - Backend + Model
    Backend completo: Modelo Notification (multi-source: alertas, eventos, QC, mensajes). 
    Repository, Use Cases (Get, MarkAsRead, Dismiss). Recibe notificaciones 
    de múltiples dominios. Preparar para consumo frontend.
```

---

## 🎯 Conclusión

**Alertas (5.x):**
- Sistema de **generación automática** backend
- Lógica de negocio compleja
- 1 fuente: recordatorios de mantenimiento

**Notificaciones (8.x):**
- Sistema de **bandeja centralizada** frontend+backend
- Multi-source (alertas, eventos, QC, mensajes)
- Usuario interactúa directamente

**Relación:**
- Alertas es **una de las fuentes** que alimenta el Centro de Notificaciones
- Hook (5.3) conecta ambos dominios
- Son complementarios, no redundantes

---

**Última actualización:** 10 de Diciembre de 2025
