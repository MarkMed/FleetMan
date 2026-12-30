# Módulo 3 - Análisis del Sistema SSE Existente

**Sprint:** #12 - User Communication System  
**Fecha:** Enero 10, 2026

---

## 📋 Resumen Ejecutivo

**Hallazgos principales:**

✅ **El sistema SSE existente SÍ funciona correctamente**  
✅ **NO hay bug crítico de singleton** (patrón EventBus → SSEManager es válido)  
⚠️ **NO existe un `NotificationService` centralizado** (cada use case crea sus instancias)  
✅ **Para mensajería: reutilizar el patrón existente** (AddNotificationUseCase → EventBus)

---

## 🔍 Arquitectura Actual

### Sistema de Notificaciones en Tiempo Real

```
┌────────────────────────────────────────────────────────────────┐
│  ANY Use Case (QuickCheck, Maintenance, etc.)                  │
│  ────────────────────────────────────────────────────────────  │
│  await addNotificationUseCase.execute(userId, notificationData)│
└──────────────────────┬─────────────────────────────────────────┘
                       │
                       ▼
┌────────────────────────────────────────────────────────────────┐
│  AddNotificationUseCase                                         │
│  ────────────────────────────────────────────────────────────  │
│  1. Valida userId                                               │
│  2. Llama UserRepository.addNotification()                      │
│  3. Emite evento: eventBus.emit('notification-created', ...)   │
└──────────────────────┬─────────────────────────────────────────┘
                       │
                       ▼
┌────────────────────────────────────────────────────────────────┐
│  UserRepository                                                 │
│  ────────────────────────────────────────────────────────────  │
│  - Crea subdocumento en User.notifications[]                   │
│  - Persiste en MongoDB                                          │
│  - Retorna Result<void, DomainError>                            │
└─────────────────────────────────────────────────────────────────┘
                       
                       ┌─ Flujo Paralelo (Fire-and-Forget) ─┐
                       │                                      │
                       ▼                                      │
┌────────────────────────────────────────────────────────────────┐
│  EventBus (Singleton)                                           │
│  apps/backend/src/infrastructure/events/event-bus.ts            │
│  ────────────────────────────────────────────────────────────  │
│  - Map<eventName, handlers[]>                                   │
│  - emit('notification-created', event)                          │
│  - Ejecuta todos los handlers registrados                       │
└──────────────────────┬─────────────────────────────────────────┘
                       │
                       ▼
┌────────────────────────────────────────────────────────────────┐
│  SSEManager (Singleton)                                         │
│  apps/backend/src/infrastructure/events/sse-manager.ts          │
│  ────────────────────────────────────────────────────────────  │
│  - Map<userId, Response[]> (multi-device support)               │
│  - Escucha 'notification-created' via EventBus                  │
│  - Pushea a TODOS los devices conectados del userId             │
│  - Formato SSE: `data: ${JSON.stringify(event)}\n\n`            │
└──────────────────────┬─────────────────────────────────────────┘
                       │
                       ▼
┌────────────────────────────────────────────────────────────────┐
│  Frontend - useNotificationObserver                             │
│  apps/frontend/src/hooks/useNotificationObserver.ts             │
│  ────────────────────────────────────────────────────────────  │
│  - EventSource conectado a GET /notifications/stream            │
│  - Recibe eventos en tiempo real (< 1 segundo)                  │
│  - onmessage: agrega a store + muestra browser notification     │
└─────────────────────────────────────────────────────────────────┘
```

---

## 📂 Archivos Clave

### 1. EventBus (Singleton Pub/Sub)

**Ubicación:** `apps/backend/src/infrastructure/events/event-bus.ts`

**Características:**
- ✅ **ES un singleton** (exporta instancia única)
- ✅ Desacopla emisores de consumidores
- ✅ Permite múltiples listeners por evento
- ✅ Error handling individual (no cascade failures)

**Código relevante:**
```typescript
class EventBus {
  private listeners: Map<string, EventHandler[]> = new Map();

  on(eventName: string, handler: EventHandler): void {
    // Registra listener
  }

  emit(eventName: string, event: any): void {
    // Ejecuta todos los handlers
    const handlers = this.listeners.get(eventName) || [];
    handlers.forEach(handler => {
      try {
        handler(event);
      } catch (error) {
        // Log error pero continúa con otros handlers
      }
    });
  }
}

// SINGLETON: Exporta instancia única
export const eventBus = new EventBus();
```

**Registro de listeners (en main.ts o similar):**
```typescript
// SSEManager se suscribe a eventos
eventBus.on('notification-created', (event: NotificationCreatedEvent) => {
  sseManager.publish(event);
});
```

---

### 2. SSEManager (Singleton SSE Connection Manager)

**Ubicación:** `apps/backend/src/infrastructure/events/sse-manager.ts`

**Características:**
- ✅ **ES un singleton** (clase instanciada una vez)
- ✅ Mantiene Map<userId, Response[]> para multi-device
- ✅ Escucha eventos de EventBus
- ✅ Pushea a TODOS los devices conectados del userId

**Código relevante:**
```typescript
class SSEManager {
  private clients: Map<string, Response[]> = new Map();

  subscribe(userId: string, res: Response): void {
    // Registra device connection
    if (!this.clients.has(userId)) {
      this.clients.set(userId, []);
    }
    this.clients.get(userId)!.push(res);

    // Auto-cleanup on disconnect
    res.on('close', () => {
      this.unsubscribe(userId, res);
    });
  }

  publish(event: NotificationCreatedEvent): void {
    const userId = event.userId;
    const userDevices = this.clients.get(userId) || [];

    // Push a TODOS los devices del usuario
    userDevices.forEach(res => {
      try {
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      } catch (error) {
        // Handle write errors (disconnected client)
      }
    });
  }
}

// SINGLETON: Exporta instancia única
export const sseManager = new SSEManager();
```

---

### 3. AddNotificationUseCase

**Ubicación:** `apps/backend/src/application/notifications/add-notification.use-case.ts`

**Características:**
- ✅ Fire-and-forget pattern (no lanza errores)
- ✅ Persiste en DB primero (crítico)
- ✅ Emite evento SSE después (nice-to-have)
- ✅ Cada instancia crea su propio UserRepository

**Código relevante:**
```typescript
export class AddNotificationUseCase {
  private userRepository: UserRepository;

  constructor() {
    this.userRepository = new UserRepository(); // Nueva instancia
  }

  async execute(userId: string, notification: AddNotificationRequest): Promise<void> {
    try {
      // 1. Validar userId
      const userIdResult = UserId.create(userId);
      if (!userIdResult.success) {
        logger.error('Invalid userId format');
        return; // Silent fail
      }

      // 2. Persistir en DB
      const addResult = await this.userRepository.addNotification(
        userIdResult.data,
        notification
      );

      if (!addResult.success) {
        logger.error('Failed to add notification');
        return; // Silent fail
      }

      // 3. Emitir evento SSE (fire-and-forget)
      try {
        eventBus.emit('notification-created', new NotificationCreatedEvent(
          userId,
          'generated_by_db',
          notification.notificationType,
          notification.message,
          new Date(),
          notification.actionUrl,
          notification.sourceType,
          notification.metadata
        ));
      } catch (eventError) {
        logger.error('Failed to emit notification-created event');
        // NO re-throw - DB persistence es lo crítico
      }

    } catch (error) {
      logger.error('Unexpected error adding notification');
      // NO re-throw - fire-and-forget
    }
  }
}
```

---

## ⚠️ Análisis: ¿Hay Bug de Singleton?

### Pregunta Original

> ¿Cada controller/use case tiene su propia instancia de NotificationService, causando que listeners y emitters estén en Maps diferentes?

### Respuesta: NO HAY BUG

**Razones:**

1. **NO existe un `NotificationService` centralizado**
   - Los use cases usan directamente `AddNotificationUseCase`
   - NO hay una clase central que maneje listeners

2. **EventBus y SSEManager SÍ son singletons**
   - `eventBus` es una instancia única exportada
   - `sseManager` es una instancia única exportada
   - Estos SÍ mantienen el estado compartido

3. **El flujo funciona así:**
   ```
   UseCase → AddNotificationUseCase (N instancias) 
     ↓
   EventBus (1 singleton) 
     ↓
   SSEManager (1 singleton)
     ↓
   Frontend (EventSource)
   ```

4. **Cada `AddNotificationUseCase` puede tener su propia instancia de `UserRepository`, pero:**
   - TODAS emiten al MISMO `eventBus` (singleton)
   - `eventBus` tiene listeners registrados una vez en main.ts
   - Esos listeners llaman al MISMO `sseManager` (singleton)

### Conclusión

✅ **El sistema actual funciona correctamente**  
✅ **NO necesitamos refactoring de singleton**  
✅ **Para mensajería: seguir el mismo patrón**

---

## 🎯 Plan para Mensajería (Módulo 3)

### Reutilizar Sistema Existente

**NO crear nueva infraestructura:**
- ❌ NO crear `MessageService` con SSE propio
- ❌ NO modificar EventBus o SSEManager
- ✅ SÍ reutilizar AddNotificationUseCase

**Flujo propuesto para mensajes:**

```typescript
// SendMessageUseCase
export class SendMessageUseCase {
  private messageRepository: MessageRepository;
  private userRepository: UserRepository;
  private addNotificationUseCase: AddNotificationUseCase; // ← Reutilizar

  async execute(input: SendMessageRequest): Promise<Result<IMessage>> {
    // 1-4. Guardar mensaje en DB
    const message = await this.messageRepository.save(newMessage);

    // 5. Notificar por SSE usando sistema existente
    await this.addNotificationUseCase.execute(
      input.recipientId,
      {
        notificationType: 'NEW_MESSAGE', // ← Nuevo tipo
        message: 'notification.message.received',
        actionUrl: `/messages/conversations/${input.senderId}`,
        sourceType: 'MESSAGING', // ← Nuevo source
        metadata: {
          messageId: message.id,
          senderId: input.senderId,
          content: message.content.substring(0, 100)
        }
      }
    );

    // AddNotificationUseCase → EventBus → SSEManager → Frontend
    // Todo el flujo SSE ya implementado ✅

    return ok(message);
  }
}
```

**Frontend ya funciona:**
```typescript
// useNotificationObserver.ts (EXTENDER)
sseClient.connect(url, (notification) => {
  // Handler existente para notificaciones genéricas
  addNotification(notification);

  // AGREGAR: Handler específico para mensajes
  if (notification.type === 'NEW_MESSAGE') {
    const { senderId, messageId, content } = notification.metadata;
    
    // Si está en la conversación, actualizar cache
    if (location.pathname === `/messages/conversations/${senderId}`) {
      queryClient.setQueryData(
        ['messages', senderId],
        (old) => ({
          ...old,
          messages: [...old.messages, {
            id: messageId,
            senderId,
            content,
            sentAt: new Date()
          }]
        })
      );
    }
  }
});
```

---

## 🔄 Refactoring POST-MVP (Opcional)

Si en el futuro quieres consolidar el patrón, considera crear un `NotificationService` centralizado:

**Ver:** [module-3-singleton-refactor.md](./module-3-singleton-refactor.md)

**Pero para MVP:**
- ✅ Sistema actual funciona
- ✅ Reutilizar patrón existente
- ✅ No sobre-ingenierizar

---

## 📚 Referencias

- [EventBus Source](../../apps/backend/src/infrastructure/events/event-bus.ts)
- [SSEManager Source](../../apps/backend/src/infrastructure/events/sse-manager.ts)
- [AddNotificationUseCase Source](../../apps/backend/src/application/notifications/add-notification.use-case.ts)
- [SSE Architecture Doc](../Real-time-Communication-SSE-Architecture.md)

---

**Documentado:** Enero 10, 2026  
**Conclusión:** Sistema actual es válido, NO requiere refactoring urgente
