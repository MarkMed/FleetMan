# Módulo 3: Messaging System - Plan de Implementación

**Sprint:** #12 - User Communication System  
**Fecha:** Enero 2026  
**Prioridad:** Alta  
**Dependencias:** Módulo 2 (Contact Management) completado

---

## 📋 Índice

1. [Overview](#overview)
2. [Problema Crítico Identificado](#problema-crítico-identificado)
3. [Fases de Implementación](#fases-de-implementación)
4. [Archivos Relacionados](#archivos-relacionados)
5. [Referencias](#referencias)

---

## Overview

### Objetivo

Implementar sistema de mensajería 1-a-1 simple reutilizando la infraestructura SSE existente para notificaciones en tiempo real.

### Características MVP

✅ Chat punto a punto (1-a-1)  
✅ Mensajes de texto simple (max 1000 chars)  
✅ Historial con fecha/hora  
✅ Paginación obligatoria (max 50 mensajes)  
✅ Notificación en tiempo real por SSE  
❌ NO incluir: estados de lectura, multimedia, edición/eliminación

### Arquitectura Actual Relevante

```
EventBus (Singleton) ← AddNotificationUseCase emite eventos
    ↓
SSEManager (Singleton) ← Escucha eventos y pushea a clientes SSE
    ↓
Frontend (EventSource) ← Recibe eventos en tiempo real
```

**Sistema existente:**
- ✅ EventBus para pub/sub in-memory
- ✅ SSEManager para mantener conexiones SSE
- ✅ AddNotificationUseCase emite `notification-created` events
- ✅ Frontend con `useNotificationObserver` hook

---

## Problema Crítico Identificado

### ⚠️ BUG: No Hay Singleton Real de NotificationService

**Situación Actual:**

```typescript
// apps/backend/src/controllers/notification.controller.ts
export class NotificationController {
  constructor() {
    this.getUserNotificationsUseCase = new GetUserNotificationsUseCase();
    this.markAsSeenUseCase = new MarkNotificationsAsSeenUseCase();
    this.countUnreadUseCase = new CountUnreadNotificationsUseCase();
  }
}

// Cada use case crea sus propias dependencias
export class GetUserNotificationsUseCase {
  constructor() {
    this.userRepository = new UserRepository(); // Nueva instancia
  }
}
```

**Problema:**
- No existe un `NotificationService` centralizado
- Cada use case crea su propia instancia de `UserRepository`
- NO hay un punto único para emitir eventos SSE
- Los use cases usan `AddNotificationUseCase` → `UserRepository.addNotification()` → `eventBus.emit()`

**Impacto:**
- ✅ El sistema actual SÍ funciona (AddNotificationUseCase → EventBus → SSEManager)
- ⚠️ NO es un singleton clásico, pero el patrón funciona
- ⚠️ Para mensajería necesitamos el mismo flujo

**Conclusión:**
- NO necesitamos refactoring urgente del sistema actual
- SÍ necesitamos seguir el mismo patrón para mensajería

---

## Fases de Implementación

### **FASE 0: Análisis Previo (Completado)**

✅ Sistema SSE existente documentado  
✅ Patrón EventBus → SSEManager identificado  
✅ Bug de singleton analizado (no crítico)  
✅ Plan de implementación definido

**Ver documentos:**
- [Real-time-Communication-SSE-Architecture.md](../Real-time-Communication-SSE-Architecture.md)
- [module-3-singleton-refactor.md](./module-3-singleton-refactor.md) (opcional POST-MVP)

---

### **FASE 1: Domain Layer**

**Archivos a crear:**

1. **Value Object: MessageId**
   - Ubicación: `packages/domain/src/value-objects/message-id.vo.ts`
   - Patrón: Igual a `MachineId`, `UserId`
   - Formato: `message_<nanoid>`

2. **Entity: Message**
   - Ubicación: `packages/domain/src/entities/message/message.entity.ts`
   - Props: `MessageId`, `senderId`, `recipientId`, `content`, `sentAt`
   - Validaciones:
     - Content no vacío, max 1000 chars
     - senderId ≠ recipientId (no auto-mensajes)

3. **Interface: IMessage**
   - Ubicación: `packages/domain/src/models/interfaces.ts`
   - Agregar interface pública

4. **Repository Port: IMessageRepository**
   - Ubicación: `packages/domain/src/ports/message.repository.ts`
   - Métodos:
     - `save(message): Promise<Result<void, DomainError>>`
     - `getConversationHistory(user1, user2, pagination): Promise<Result<data, DomainError>>`
     - `findById(messageId): Promise<Result<Message, DomainError>>`

**Ver detalles:** [module-3-phase-1-domain.md](./module-3-phase-1-domain.md)

---

### **FASE 2: Persistence Layer**

**Archivos a crear:**

1. **Mongoose Schema: MessageModel**
   - Ubicación: `packages/persistence/src/models/message.model.ts`
   - Estructura:
     ```typescript
     {
       _id: string,           // message_xxxx (custom ID)
       senderId: string,      // user_xxxx
       recipientId: string,   // user_xxxx
       content: string,       // max 1000 chars
       sentAt: Date
     }
     ```
   - **Índices críticos:**
     - `{ senderId: 1, recipientId: 1, sentAt: -1 }`
     - `{ recipientId: 1, senderId: 1, sentAt: -1 }`

2. **Repository Implementation: MessageRepository**
   - Ubicación: `packages/persistence/src/repositories/message.repository.ts`
   - Implementa `IMessageRepository`
   - Query bidireccional con `$or` para conversaciones

**Ver detalles:** [module-3-phase-2-persistence.md](./module-3-phase-2-persistence.md)

---

### **FASE 3: Contracts Layer**

**Archivos a crear:**

1. **Zod Schemas**
   - Ubicación: `packages/contracts/src/message.contract.ts`
   - Schemas:
     - `SendMessageRequestSchema` - Body: `{ recipientId, content }`
     - `ConversationParamsSchema` - Path: `{ otherUserId }`
     - `ConversationHistoryQuerySchema` - Query: `{ page, limit }`
     - `MessageSchema` - DTO del mensaje
     - `ConversationHistoryResponseSchema` - Response paginada

2. **Export Types**
   - Actualizar `packages/contracts/src/index.ts`

**Ver detalles:** [module-3-phase-3-contracts.md](./module-3-phase-3-contracts.md)

---

### **FASE 4: Application Layer**

**Archivos a crear:**

1. **SendMessageUseCase**
   - Ubicación: `apps/backend/src/application/comms/send-message.use-case.ts`
   - Flujo:
     1. Validar senderId y recipientId existen
     2. **CRÍTICO:** Validar relación de contacto (`userRepository.isContact()`)
     3. Crear entidad `Message.create()`
     4. Persistir con `messageRepository.save()`
     5. **BIFURCACIÓN:** Llamar a `AddNotificationUseCase` para notificar por SSE
     6. Retornar `Result<IMessage, DomainError>`

2. **GetConversationHistoryUseCase**
   - Ubicación: `apps/backend/src/application/comms/get-conversation-history.use-case.ts`
   - Flujo:
     1. Validar ambos usuarios existen
     2. (Opcional) Validar relación de contacto
     3. Obtener historial paginado
     4. Mapear `Message[]` → `IMessage[]`
     5. Retornar resultado paginado

**Ver detalles:** [module-3-phase-4-application.md](./module-3-phase-4-application.md)

---

### **FASE 5: Interfaces Layer (HTTP)**

**Archivos a crear:**

1. **MessageController**
   - Ubicación: `apps/backend/src/controllers/message.controller.ts`
   - Métodos:
     - `send(req, res)` - POST mensaje
     - `getHistory(req, res)` - GET historial

2. **Router: message.routes.ts**
   - Ubicación: `apps/backend/src/routes/message.routes.ts`
   - Endpoints:
     - `POST /api/v1/messages` - Enviar mensaje
     - `GET /api/v1/messages/conversations/:otherUserId` - Obtener historial

3. **Montar Router**
   - Actualizar `apps/backend/src/routes/index.ts`
   - `router.use('/messages', messageRoutes)`

**Ver detalles:** [module-3-phase-5-interfaces.md](./module-3-phase-5-interfaces.md)

---

### **FASE 6: Frontend Integration**

**Archivos a modificar:**

1. **Extender useNotificationObserver**
   - Ubicación: `apps/frontend/src/hooks/useNotificationObserver.ts`
   - Agregar handler para `notification.type === 'NEW_MESSAGE'`
   - Actualizar cache de TanStack Query si está en conversación

2. **Crear Components**
   - `ConversationListScreen` - Lista de conversaciones
   - `ChatScreen` - Vista de chat individual
   - `MessageBubble` - Componente de mensaje

3. **Crear Services**
   - `apps/frontend/src/services/api/messageService.ts`
   - Métodos: `sendMessage()`, `getConversationHistory()`

4. **Crear Hooks**
   - `apps/frontend/src/hooks/useMessages.ts`
   - Integración con TanStack Query

**Ver detalles:** [module-3-phase-6-frontend.md](./module-3-phase-6-frontend.md)

---

### **FASE 7: Testing E2E**

**Casos de prueba:**

1. Usuario A envía mensaje a Usuario B
2. Usuario B recibe notificación por SSE (< 1s)
3. Si Usuario B está en chat, mensaje aparece instantáneamente
4. Si Usuario B está en otra página, ve badge de notificación
5. Validaciones: no enviar a no-contactos, no auto-mensajes

**Ver detalles:** [module-3-phase-7-testing.md](./module-3-phase-7-testing.md)

---

## Archivos Relacionados

### Archivos Existentes (No Modificar)

**Backend - Infrastructure:**
- ✅ `apps/backend/src/infrastructure/events/event-bus.ts` - Singleton pub/sub
- ✅ `apps/backend/src/infrastructure/events/sse-manager.ts` - Maneja conexiones SSE
- ✅ `apps/backend/src/application/notifications/add-notification.use-case.ts` - Emite eventos SSE

**Frontend:**
- ✅ `apps/frontend/src/services/sseClient.ts` - Cliente SSE con reconexión
- ✅ `apps/frontend/src/hooks/useNotificationObserver.ts` - Hook SSE

### Archivos a Crear (Por Fase)

Ver documentos específicos de cada fase:
- [FASE 1 - Domain Layer](./module-3-phase-1-domain.md)
- [FASE 2 - Persistence Layer](./module-3-phase-2-persistence.md)
- [FASE 3 - Contracts Layer](./module-3-phase-3-contracts.md)
- [FASE 4 - Application Layer](./module-3-phase-4-application.md)
- [FASE 5 - Interfaces Layer](./module-3-phase-5-interfaces.md)
- [FASE 6 - Frontend Integration](./module-3-phase-6-frontend.md)
- [FASE 7 - Testing E2E](./module-3-phase-7-testing.md)

---

## Referencias

### Documentación Técnica

- [Real-time Communication SSE Architecture](../Real-time-Communication-SSE-Architecture.md) - Arquitectura completa del sistema SSE
- [User Communication MVP](../features/user-communication-mvp.md) - Especificación completa del Módulo 3
- [Singleton Refactor (Opcional)](./module-3-singleton-refactor.md) - Refactoring POST-MVP

### Decisiones de Diseño

**Validación de Contactos:**
- ✅ Solo senderId debe tener a recipientId como contacto (más flexible)
- ❌ NO requerir contacto mutuo (más restrictivo)

**Historial Histórico:**
- ✅ Si A remueve a B como contacto, PUEDE ver mensajes antiguos
- Historial es inmutable

**Rate Limiting:**
- ⏳ POST-MVP (max 50 mensajes/hora por usuario)

**Logs de Auditoría:**
- ✅ Solo metadata (timestamp, userIds)
- ❌ NO loggear content (GDPR)

---

**Documentado:** Enero 10, 2026  
**Próxima Revisión:** Post-implementación FASE 1
