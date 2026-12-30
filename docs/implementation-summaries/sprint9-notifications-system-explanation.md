# 🎯 Sprint #9: Centro de Notificaciones Completo

## **Estado Actual del Sprint** ✅

### **✅ Tarea 8.1 COMPLETADA (Domain + Contracts + Persistence)**

**Trabajo realizado (Diciembre 17, 2025):**

1. **Domain Layer** (`packages/domain/`):
   - ✅ Creado `NotificationEnums.ts` con constantes SSOT:
     - `NOTIFICATION_TYPES`: `['success', 'warning', 'error', 'info']`
     - `NOTIFICATION_SOURCE_TYPES`: `['QUICKCHECK', 'EVENT', 'MAINTENANCE', 'SYSTEM']`
   - ✅ Refinado `INotification` interface como subdocumento embebido (no entidad standalone):
     - Campos: `id`, `notificationType`, `message`, `wasSeen`, `notificationDate`, `actionUrl`, `sourceType`
     - **Decisión clave:** Usar `actionUrl` (en vez de `sourceId`) para navegación directa
   - ✅ Extendido `IUser`, `IClientUser`, `IProviderUser` con `notifications?: readonly INotification[]`
   - ✅ Extendido `IUserRepository` con 4 métodos:
     - `addNotification(userId, notification)` → Agrega notificación
     - `getUserNotifications(userId, filters)` → Obtiene con paginación/filtros
     - `markNotificationsAsSeen(userId, notificationIds)` → Batch update
     - `countUnreadNotifications(userId)` → Contador para badge

2. **Contracts Layer** (`packages/contracts/`):
   - ✅ Creado `notification.contract.ts` con 6 schemas Zod:
     - `NotificationSchema` (validación completa con `z.coerce.date()`)
     - `AddNotificationRequestSchema` (con validación `.url()` para `actionUrl`)
     - `MarkAsSeenRequestSchema` (máximo 100 IDs batch)
     - `GetNotificationsQuerySchema` (paginación + `onlyUnread` filter)
     - `GetNotificationsResponseSchema` (respuesta paginada completa)
     - `UnreadCountResponseSchema` (para badge)
   - ✅ Exportados 6 types inferidos de schemas

3. **Persistence Layer** (`packages/persistence/`):
   - ✅ Creado `NotificationSubSchema` en `user.model.ts`:
     - Subdocumento con `_id: true` (auto-generación MongoDB)
     - Campos: `notificationType` (enum), `message` (maxlength 500), `wasSeen` (default false), `notificationDate` (default Date.now), `actionUrl` (sparse), `sourceType` (enum, sparse)
   - ✅ Agregado índice compuesto: `{ 'notifications.wasSeen': 1, 'notifications.notificationDate': -1 }` para queries rápidas
   - ✅ Implementados 4 métodos en `UserRepository`:
     - `addNotification()` → MongoDB `$push` con validación de usuario existente
     - `getUserNotifications()` → Filtro + sort + paginación in-memory (subdocumento)
     - `markNotificationsAsSeen()` → `$set` con `arrayFilters` (batch update atómico)
     - `countUnreadNotifications()` → Filtro simple sobre subdocumentos

4. **Refactoring DRY/SSOT:**
   - ✅ Eliminadas 12+ repeticiones de enums hardcodeados en 5 archivos
   - ✅ Centralizado en `NotificationEnums.ts` siguiendo patrón existente (`DayOfWeek.ts`)

5. **Compilación y Verificación:**
   - ✅ Domain build exitoso
   - ✅ Contracts build exitoso
   - ✅ Persistence build + typecheck exitoso
   - ✅ Backend typecheck exitoso
   - ✅ Cero errores TypeScript

**Arquitectura validada:** Patrón QuickCheck-Machine aplicado a Notification-User (subdocumento embebido, NO colección separada).

---

## **💡 TIPS CRÍTICOS para Tarea 8.2 (Application Layer Backend)**

### **Para el Agente IA que implementará Use Cases + Controllers:**

#### **🔑 1. Estructura de Use Cases (4 archivos en `apps/backend/src/application/notifications/use-cases/`):**

```typescript
// add-notification.use-case.ts
export class AddNotificationUseCase {
  constructor(private userRepository: IUserRepository) {}
  
  async execute(request: {
    userId: string;
    notification: {
      notificationType: NotificationType;
      message: string;
      actionUrl?: string; // 🚨 IMPORTANTE: Siempre incluir si es posible (mejor UX)
      sourceType?: NotificationSourceType;
    };
  }): Promise<Result<void, DomainError>> {
    // 1. Crear UserId VO
    const userIdResult = UserId.create(request.userId);
    if (!userIdResult.success) return err(userIdResult.error);
    
    // 2. Invocar repository
    return await this.userRepository.addNotification(
      userIdResult.data,
      request.notification
    );
  }
}
```

**Patrón para los otros 3 Use Cases:**
- `GetUserNotificationsUseCase` → Similar pero retorna `Result<PaginatedNotifications, DomainError>`
- `MarkNotificationsAsSeenUseCase` → Validar array no vacío antes de invocar repo
- `CountUnreadNotificationsUseCase` → El más simple, directo al repo

#### **🔑 2. Controller Pattern (RESTful):**

```typescript
// notification.controller.ts
export class NotificationController {
  
  // GET /api/users/:userId/notifications
  async getNotifications(req: Request, res: Response) {
    // 1. Validar ownership: req.user.id === req.params.userId
    if (req.user.id !== req.params.userId) {
      return res.status(403).json({ success: false, error: 'Forbidden' });
    }
    
    // 2. Parsear query con Zod
    const queryResult = GetNotificationsQuerySchema.safeParse({
      onlyUnread: req.query.onlyUnread === 'true',
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 20
    });
    
    if (!queryResult.success) {
      return res.status(400).json({ success: false, error: queryResult.error });
    }
    
    // 3. Invocar Use Case
    const result = await this.getNotificationsUseCase.execute({
      userId: req.params.userId,
      filters: queryResult.data
    });
    
    // 4. Mapear Result → HTTP Response
    if (!result.success) {
      return res.status(500).json({ success: false, error: result.error.message });
    }
    
    return res.status(200).json({ success: true, data: result.data });
  }
  
  // PATCH /api/users/:userId/notifications/mark-seen
  // GET /api/users/:userId/notifications/unread-count
  // ... (mismo patrón)
}
```

#### **🔑 3. Rutas (en `apps/backend/src/routes/notification.routes.ts`):**

```typescript
import { Router } from 'express';
import { authMiddleware } from '../middlewares/auth.middleware';

const router = Router();

// Todas las rutas requieren autenticación
router.use(authMiddleware);

router.get('/users/:userId/notifications', notificationController.getNotifications);
router.patch('/users/:userId/notifications/mark-seen', notificationController.markAsSeen);
router.get('/users/:userId/notifications/unread-count', notificationController.getUnreadCount);

export default router;
```

#### **🚨 4. VALIDACIONES CRÍTICAS (NO OMITIR):**

1. **Ownership:** Usuario solo puede acceder a SUS notificaciones
   ```typescript
   if (req.user.id !== req.params.userId) {
     return res.status(403).json({ success: false, error: 'Forbidden: Cannot access other user notifications' });
   }
   ```

2. **Zod parsing:** SIEMPRE parsear request body/query con schemas antes de invocar Use Cases
   ```typescript
   const parsed = MarkAsSeenRequestSchema.safeParse(req.body);
   if (!parsed.success) return res.status(400).json({ error: parsed.error });
   ```

3. **Result pattern:** Use Cases retornan `Result<T, DomainError>`, NUNCA throw exceptions
   ```typescript
   const result = await useCase.execute(...);
   if (!result.success) {
     // Mapear DomainError.code a HTTP status code apropiado
     const statusCode = result.error.code === 'NOT_FOUND' ? 404 : 500;
     return res.status(statusCode).json({ success: false, error: result.error.message });
   }
   ```

#### **🔑 5. DATO CLAVE: `actionUrl` es OPCIONAL pero CRÍTICO para UX:**

Cuando integres desde otras funcionalidades (ej: QuickCheck):
```typescript
// ✅ BUENO: Incluye actionUrl para navegación directa
await addNotificationUseCase.execute({
  userId: machine.ownerId,
  notification: {
    notificationType: 'warning',
    message: 'QuickCheck DESAPROBADO: Excavadora CAT-320 requiere atención',
    actionUrl: `/machines/${machineId}/quickchecks/${quickCheckId}`, // 🎯 Usuario puede hacer click
    sourceType: 'QUICKCHECK'
  }
});

// ❌ MALO: Sin actionUrl (notificación sin acción)
await addNotificationUseCase.execute({
  userId: machine.ownerId,
  notification: {
    notificationType: 'warning',
    message: 'QuickCheck DESAPROBADO: Excavadora CAT-320 requiere atención'
    // ⚠️ Usuario ve notificación pero no puede navegar al detalle
  }
});
```

#### **🔑 6. Error Handling en Use Cases:**

```typescript
// En Use Cases, NUNCA throw. Siempre retorna Result<T, DomainError>
async execute(request): Promise<Result<void, DomainError>> {
  try {
    // Validaciones
    const userIdResult = UserId.create(request.userId);
    if (!userIdResult.success) {
      return err(userIdResult.error); // ✅ Propagar error de VO
    }
    
    // Lógica negocio
    const result = await this.repository.addNotification(...);
    if (!result.success) {
      return err(result.error); // ✅ Propagar error de persistencia
    }
    
    return ok(undefined); // ✅ Éxito
  } catch (error: any) {
    // ⚠️ Solo capturar errores inesperados (no DomainErrors)
    return err(DomainError.create('UNEXPECTED_ERROR', error.message));
  }
}
```

#### **🔑 7. Testing rápido con curl:**

```bash
# 1. Crear notificación (desde otra funcionalidad, no endpoint público)
# (Se invoca desde AddNotificationUseCase.execute() internamente)

# 2. Obtener notificaciones
curl -X GET "http://localhost:3000/api/users/USER_ID/notifications?onlyUnread=true&page=1&limit=20" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# 3. Marcar como vistas
curl -X PATCH "http://localhost:3000/api/users/USER_ID/notifications/mark-seen" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"notificationIds": ["notification_id_1", "notification_id_2"]}'

# 4. Contador unread
curl -X GET "http://localhost:3000/api/users/USER_ID/notifications/unread-count" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

---

## **Objetivo del Sprint**

Construir un **sistema completo de notificaciones multi-dispositivo** que permita a los usuarios recibir, visualizar y gestionar notificaciones generadas por diferentes funcionalidades del sistema (QuickCheck, Eventos, Alertas, etc.). El sistema debe ser **persistente** (base de datos), **reactivo** (toasts automáticos) y **extensible** (fácil de integrar desde otras features).

---

## **¿Qué se construirá?**

### **Backend:**
- Modelo de datos `Notification` embebido en el modelo `User` (sin entidad independiente)
- API REST con 3 endpoints para crear, consultar y marcar notificaciones como vistas
- Lógica de negocio encapsulada en Use Cases modulares

### **Frontend:**
- Bandeja de notificaciones (página completa con lista paginada)
- Badge contador en navbar (muestra notificaciones no leídas)
- Toasts automáticos cuando llegan nuevas notificaciones
- Sistema Observer que escucha cambios y reacciona en tiempo real

### **Integración:**
- Primera implementación real: QuickCheck → Notificaciones
- Documentación del patrón para facilitar futuras integraciones

---

## **Tareas y sus Propósitos**

### **📦 Tarea 8.1: Domain + Contracts + Persistence (5hs)**
**Propósito:** Establecer la **base de datos** del sistema de notificaciones

**¿Qué se hace?**
- **Domain Layer:** Crear clase `Notification` en `packages/domain` con propiedades:
  - `_id`, `notificationType` (success/warning/error/info), `message`, `wasSeen`, `notificationDate`, `sourceId`, `sourceType`
  - Extender clase `User` agregando `notifications: Notification[]`

- **Contracts Layer:** Crear DTOs en `packages/contracts`:
  - `NotificationDTO` (respuesta API)
  - `CreateNotificationDTO` (crear notificación)
  - `GetNotificationsQueryDTO` (filtros: onlyUnread, pagination)
  - `MarkAsSeenRequestDTO` (array de IDs a marcar)
  - Todos con schemas Zod para validación isomórfica

- **Persistence Layer:** Modificar `UserSchema` (Mongoose):
  - Agregar subdocumento `NotificationSubSchema` con los campos mencionados
  - Extender `UserRepository` con métodos:
    - `addNotification(userId, notification)` → Agrega notificación al array del usuario
    - `getUserNotifications(userId, filters)` → Obtiene notificaciones con filtros
    - `markNotificationsAsSeen(userId, notificationIds)` → Actualiza estado `wasSeen`
    - `countUnreadNotifications(userId)` → Cuenta no leídas para el badge
  - Crear mappers para convertir Domain ↔ Persistence

**Resultado:** Infraestructura de datos lista para persistir notificaciones dentro de usuarios.

---

### **⚙️ Tarea 8.2: Application Layer Backend (6hs)**
**Propósito:** Construir la **lógica de negocio** y **API REST** del sistema

**¿Qué se hace?**
- **Use Cases:** Crear 4 casos de uso modulares en `apps/backend/src/application/notifications/use-cases/`:
  1. `AddNotificationUseCase` → Valida userId, construye Notification, invoca UserRepository.addNotification
  2. `GetUserNotificationsUseCase` → Obtiene notificaciones con filtros, las ordena por fecha desc, mapea a DTOs
  3. `MarkNotificationsAsSeenUseCase` → Valida ownership (el usuario solo puede marcar sus propias notificaciones), actualiza estado
  4. `CountUnreadNotificationsUseCase` → Retorna contador para el badge

- **Controller:** Crear `NotificationController` con 3 endpoints:
  - `GET /api/users/:userId/notifications?onlyUnread=true&page=1&limit=20` → Invocar GetUserNotificationsUseCase
  - `PATCH /api/users/:userId/notifications/mark-seen` (body: `{notificationIds: [...]}`) → Invocar MarkNotificationsAsSeenUseCase
  - `GET /api/users/:userId/notifications/unread-count` → Invocar CountUnreadNotificationsUseCase

- **Routes:** Registrar rutas en router existente
- **Middleware:** Validar autenticación y ownership (verificar `req.user.id === userId`)
- **Validación:** Usar DTOs Zod en controllers para validar entrada

**Resultado:** API REST funcional para gestionar notificaciones desde el frontend.

---

### **🎨 Tarea 8.3: Frontend UI Components (4hs)**
**Propósito:** Crear los **componentes visuales** de la interfaz de notificaciones

**¿Qué se hace?**
- **NotificationBadge** (para navbar):
  - Icono de campana + badge circular rojo con contador
  - Props: `unreadCount`
  - Animación `pulse` cuando incrementa el contador
  - Click navega a `/notifications`

- **NotificationList** (página bandeja):
  - Header: título "Notificaciones" + botón "Marcar todas como leídas"
  - Renderiza lista de `NotificationItem`
  - Estados: loading (skeleton), empty (mensaje vacío), error (retry button)
  - Layout responsive (móvil: ancho completo, desktop: max-width centrado)

- **NotificationItem** (card individual):
  - Props: `notification`, `onMarkAsSeen`
  - Renderiza: icono + color según tipo, mensaje, timestamp relativo (date-fns)
  - Estado visual: border azul + background si unread
  - Click marca como vista

- **NotificationToast** (componente toast):
  - Recibe notificación nueva
  - Muestra toast temporal (5s) con tipo, mensaje corto
  - Librería: `react-hot-toast` o `sonner`

- **NotificationsScreen** (página `/notifications`):
  - Wrapper que contiene `NotificationList`
  - Ruta protegida (requiere autenticación)

**Resultado:** UI completa pero sin datos reales (props mockeadas para desarrollo).

---

### **🔌 Tarea 8.4: Frontend Integration + Observer (5hs)**
**Propósito:** Conectar UI con API y crear el **sistema reactivo** de notificaciones en tiempo real

**¿Qué se hace?**
- **Service:** Crear `notificationService.ts` con métodos type-safe:
  - `getUserNotifications(userId, filters)` → `GET /api/users/:userId/notifications`
  - `markAsSeen(userId, notificationIds)` → `PATCH /api/users/:userId/notifications/mark-seen`
  - `getUnreadCount(userId)` → `GET /api/users/:userId/notifications/unread-count`

- **TanStack Query Hooks:**
  - `useNotifications(userId, filters)` → Query con `refetchInterval: 30000` (polling cada 30s), `refetchOnWindowFocus: true`
  - `useUnreadCount(userId)` → Query separada para badge (refetch más frecuente)
  - `useMarkAsSeen()` → Mutation con invalidación automática de cache

- **Observer Pattern:** Crear hook `useNotificationObserver()`:
  - Escucha cambios en TanStack Query cache (específicamente query `['notifications', userId]`)
  - Compara con estado previo (useRef) para detectar notificaciones nuevas
  - Si detecta nueva notificación `unread` → dispara toast con `toast.success()` / `toast.warning()` / etc.
  - Lógica: `if (prevLength < currentLength && currentNotifications[0].wasSeen === false) → toast`

- **Integration:**
  - Crear `NotificationObserver` wrapper component
  - Incluirlo en layout raíz de la app (envuelve rutas autenticadas)
  - Inyecta `useNotificationObserver()` + `<Toaster />` (react-hot-toast)

- **Badge integration:** Conectar `NotificationBadge` con `useUnreadCount()` en navbar global

**Resultado:** Sistema funcional end-to-end. Notificaciones se consultan automáticamente cada 30s, toasts aparecen al llegar nuevas, badge muestra contador actualizado.

---

### **🔗 Tarea 6.6: Integración QuickCheck → Notificaciones (4hs)**
**Propósito:** Implementar la **primera integración real** que valida el flujo completo del sistema

**¿Qué se hace?**
- **Hook en ExecuteQuickCheckUseCase:**
  - Detectar cuando resultado es `FAIL`
  - Invocar `AddNotificationUseCase.execute()` con:
    - `userId`: ID del usuario asociado a la máquina
    - `notification`: `{ notificationType: 'warning', message: 'QuickCheck FAIL: ${machineName} tiene ${failedCount} items reprobados. Revisar detalles.', sourceId: quickCheckId, sourceType: 'QUICKCHECK' }`
  - Manejo de errores: log si falla creación (no bloquear flujo QC)

- **Testing end-to-end completo:**
  1. Ejecutar QuickCheck con resultado FAIL desde frontend
  2. Verificar notificación creada en BD (query `User.notifications`)
  3. Verificar notificación visible en bandeja frontend (por polling o refresh)
  4. Verificar toast disparado automáticamente si observer está activo
  5. Marcar notificación como vista manualmente
  6. Verificar badge actualizado (contador disminuye)

**Resultado:** Primera integración funcional que demuestra el valor del sistema. Valida flujo: Domain → Application → Persistence → API → Frontend → Observer → Toast.

---

### **📚 Tarea 8.5: Documentación Patrón Integración (1hs)**
**Propósito:** Facilitar que **otras funcionalidades** integren notificaciones en sprints futuros

**¿Qué se hace?**
Crear guía Markdown en `/docs/integration-patterns/notifications-integration-guide.md`:

- **Sección 1 - Resumen:** Cómo otras funcionalidades invocan el sistema
- **Sección 2 - Arquitectura:** Diagrama de flujo (Funcionalidad → AddNotificationUseCase → UserRepository → Notification embebida en User)
- **Sección 3 - Uso desde Backend:**
  - Ejemplo de código: `await addNotificationUseCase.execute({ userId, notification: {...} })`
  - Parámetros requeridos y opcionales
  - Tipos de notificación disponibles (success/warning/error/info) y cuándo usar cada uno

- **Sección 4 - Ejemplos reales:**
  - QuickCheck FAIL → `warning`
  - Evento crítico registrado → `error`
  - Mantenimiento próximo → `info`
  - Acción exitosa (ej: máquina registrada) → `success`

- **Sección 5 - Mejores prácticas:**
  - Mensajes claros y accionables para usuario final
  - Incluir `sourceId` para referencias (permite navegar desde notificación a recurso)
  - Evitar spam (no notificar acciones triviales)

- **Sección 6 - Frontend:** Cómo se consume (TanStack Query + Observer + Toast)
- **Sección 7 - Testing:** Cómo testear integración (unitario Use Case + e2e flujo completo)

**Resultado:** Guía clara que permite a desarrolladores integrar notificaciones en 15-20 minutos para futuras features (Eventos Sprint #10, Alertas Sprint #11, etc.).

---

## **Flujo Técnico Completo (End-to-End)**

```
1. Usuario ejecuta QuickCheck con resultado FAIL
                ↓
2. ExecuteQuickCheckUseCase detecta fallo
                ↓
3. Invoca AddNotificationUseCase.execute({...})
                ↓
4. AddNotificationUseCase construye Notification
                ↓
5. UserRepository.addNotification() persiste en User.notifications (MongoDB)
                ↓
6. Frontend polling (30s) o refetch detecta nueva notificación
                ↓
7. TanStack Query actualiza cache
                ↓
8. useNotificationObserver detecta cambio en cache
                ↓
9. Observer compara con estado previo → detecta nueva unread
                ↓
10. Dispara toast.warning() con mensaje
                ↓
11. Badge en navbar actualiza contador (unreadCount++)
                ↓
12. Usuario ve toast + badge actualizado en tiempo real
                ↓
13. Usuario navega a /notifications (click en badge)
                ↓
14. NotificationList renderiza lista con NotificationItem
                ↓
15. Usuario hace click en NotificationItem
                ↓
16. useMarkAsSeen mutation invoca API PATCH /mark-seen
                ↓
17. Backend actualiza User.notifications[].wasSeen = true
                ↓
18. TanStack Query invalida cache + refetch
                ↓
19. Badge actualiza contador (unreadCount--)
                ↓
20. NotificationItem cambia estilo visual (border gris, sin background)
```

---

## **Distribución Temporal (Lunes-Sábado)**

| Día | Tareas | Horas | Objetivo del Día |
|-----|--------|-------|------------------|
| **Domingo** | 20.1, 20.2, 20.3, 21.2 | 8.8hs | Overhead académico/gestión |
| **Lunes** | 8.1 | 5hs | Backend completo - Capa Base (Domain + Persistence + Contracts) |
| **Martes** | 8.2 | 6hs | Backend completo - Application Layer (Use Cases + Controllers + API) |
| **Miércoles** | 8.3 | 4hs | Frontend - UI Components (Bandeja + Badge + Toast) |
| **Jueves** | 8.4 | 5hs | Frontend - Integration + Observer (Services + TanStack Query + Observer Pattern) |
| **Viernes** | 6.6 | 4hs | Primera integración real (QuickCheck → Notif) + Testing e2e |
| **Sábado** | 8.5 | 1hs | Documentación + Buffer 1.2hs para ajustes finales |

---

## **¿Por qué esta secuencia?**

1. **Lunes-Martes (Backend primero):** Construimos la API completa. Al final del martes, se puede testear con Postman/Insomnia.

2. **Miércoles-Jueves (Frontend después):** Con API lista, frontend puede consumir datos reales (no mocks). El Observer se implementa al final cuando todo lo demás funciona.

3. **Viernes (Integración):** Con backend + frontend listos, agregamos el hook en QuickCheck y validamos el flujo completo.

4. **Sábado (Documentación + Buffer):** Documentamos el patrón + tenemos 1.2hs de margen para imprevistos.

---

## **Criterios de Éxito del Sprint**

✅ **Backend:**
- [x] **Tarea 8.1:** Domain + Contracts + Persistence completos ✅
  - [x] INotification interface embebida en User
  - [x] NotificationEnums.ts centralizados (DRY/SSOT)
  - [x] 6 schemas Zod con validaciones
  - [x] NotificationSubSchema en user.model.ts
  - [x] 4 métodos implementados en UserRepository
  - [x] Índice compuesto MongoDB para performance
  - [x] Compilación exitosa en todos los packages
- [ ] **Tarea 8.2:** API REST funcional (3 endpoints) → **PRÓXIMO**
- [ ] **Tarea 8.2:** Use Cases modulares testeables → **PRÓXIMO**

✅ **Frontend:**
- [ ] Bandeja de notificaciones navegable (`/notifications`)
- [ ] Badge contador en navbar actualizado en tiempo real
- [ ] Toasts automáticos al llegar nuevas notificaciones

✅ **Integración:**
- [ ] QuickCheck FAIL genera notificación visible
- [ ] Flujo e2e funcional: QC fail → BD → API → Bandeja → Toast → Marcar vista

✅ **Extensibilidad:**
- [ ] Patrón documentado para futuras integraciones (Eventos, Alertas, etc.)

---

## **Resumen Ultra-Compacto (Elevator Pitch)**

> **Sprint #9 construye un sistema completo de notificaciones en 6 días:** Backend (modelo embebido en User + API REST), Frontend (bandeja + badge + toasts automáticos con Observer Pattern), primera integración real (QuickCheck FAIL → Notificación), y documentación del patrón para facilitar futuras integraciones. Al final del sprint, usuarios verán notificaciones en tiempo real cuando sucedan eventos importantes en el sistema, con persistencia multi-dispositivo garantizada por base de datos.

---

## **Accuracy de las Tareas (Auto-evaluación)**

| Aspecto | Evaluación | Justificación |
|---------|------------|---------------|
| **Cobertura funcional** | ⭐⭐⭐⭐⭐ | Cubre 100% requisitos MVP (persistencia, UI, toasts, multi-dispositivo) |
| **Secuencia lógica** | ⭐⭐⭐⭐⭐ | Backend → Frontend → Integración (orden correcto) |
| **Granularidad** | ⭐⭐⭐⭐⭐ | Tareas por capa (Domain, Application, UI, Integration) facilitan tracking |
| **Modularidad** | ⭐⭐⭐⭐⭐ | Use Cases encapsulados, componentes reutilizables |
| **Extensibilidad** | ⭐⭐⭐⭐⭐ | Patrón documentado facilita Sprint #10+ |
| **Realismo temporal** | ⭐⭐⭐⭐ | 33.8hs + 1.2hs buffer (realista, no sobre-optimista) |
| **Testing** | ⭐⭐⭐⭐ | E2E en 6.6, unitario implícito en Use Cases |
| **Arquitectura** | ⭐⭐⭐⭐⭐ | Observer Pattern + TanStack Query (solución elegante) |

**Conclusión:** Las tareas están bien diseñadas, con scope claro, secuencia lógica y arquitectura sólida. La distribución temporal es realista y el sistema resultante es extensible para sprints futuros.
