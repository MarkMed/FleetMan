# Módulo 3 - FASE 4: Application Layer (Use Cases)

**Sprint:** #12 - User Communication System  
**Dependencias:** FASE 1-3 completadas  
**Estimación:** 4-6 horas

---

## 📋 Objetivo

Implementar la lógica de negocio para enviar mensajes y obtener historial de conversaciones, integrando con el sistema SSE existente para notificaciones en tiempo real.

---

## 🎯 Archivos a Crear

### 1. SendMessageUseCase

**Ubicación:** `apps/backend/src/application/comms/send-message.use-case.ts`

#### Responsabilidades

1. Validar formato de `senderId` y `recipientId`
2. Verificar que ambos usuarios existen y están activos
3. **CRÍTICO:** Validar relación de contacto (solo mensajes entre contactos)
4. Validar que senderId ≠ recipientId (no auto-mensajes)
5. Crear entidad `Message` con validaciones de dominio
6. Persistir mensaje en DB
7. **BIFURCACIÓN:** Notificar a recipientId por SSE
8. Retornar mensaje guardado al sender

#### Implementación Base

```typescript
import { 
  UserId, 
  MessageId, 
  Message, 
  Result, 
  DomainError,
  ok,
  err 
} from '@packages/domain';
import { MessageRepository, UserRepository } from '@packages/persistence';
import { AddNotificationUseCase } from '../notifications/add-notification.use-case';
import { logger } from '../../config/logger.config';
import type { SendMessageRequest } from '@packages/contracts';

/**
 * Use Case: Send Message
 * 
 * Responsabilidades:
 * 1. Validar usuarios (existen, activos, contactos)
 * 2. Crear y persistir mensaje
 * 3. Notificar a recipiente por SSE
 * 4. Retornar mensaje al sender
 * 
 * Validaciones críticas:
 * - Solo entre contactos (userRepository.isContact)
 * - No auto-mensajes (senderId ≠ recipientId)
 * - Content max 1000 chars (validado en Message entity)
 * 
 * Sprint #12 - Módulo 3: Messaging
 */
export class SendMessageUseCase {
  private messageRepository: MessageRepository;
  private userRepository: UserRepository;
  private addNotificationUseCase: AddNotificationUseCase;

  constructor() {
    this.messageRepository = new MessageRepository();
    this.userRepository = new UserRepository();
    this.addNotificationUseCase = new AddNotificationUseCase();
  }

  /**
   * Ejecuta el caso de uso de enviar mensaje
   * 
   * @param input - senderId (JWT), recipientId, content
   * @returns Result<IMessage, DomainError> - Mensaje guardado o error
   */
  async execute(input: SendMessageRequest & { senderId: string }): Promise<Result<any, DomainError>> {
    logger.info({ 
      senderId: input.senderId, 
      recipientId: input.recipientId 
    }, 'Sending message');

    try {
      // 1. Validar formato de IDs
      const senderIdResult = UserId.create(input.senderId);
      const recipientIdResult = UserId.create(input.recipientId);

      if (!senderIdResult.success) {
        return err(DomainError.create('INVALID_INPUT', `Invalid sender ID: ${senderIdResult.error.message}`));
      }

      if (!recipientIdResult.success) {
        return err(DomainError.create('INVALID_INPUT', `Invalid recipient ID: ${recipientIdResult.error.message}`));
      }

      // 2. Validar que no sea auto-mensaje
      if (input.senderId === input.recipientId) {
        return err(DomainError.forbidden('Cannot send message to yourself'));
      }

      // 3. Verificar que ambos usuarios existen y están activos
      const [senderResult, recipientResult] = await Promise.all([
        this.userRepository.findById(senderIdResult.data),
        this.userRepository.findById(recipientIdResult.data)
      ]);

      if (!senderResult.success) {
        return err(DomainError.notFound('Sender not found'));
      }

      if (!recipientResult.success) {
        return err(DomainError.notFound('Recipient not found'));
      }

      // 4. VALIDACIÓN CRÍTICA: Solo entre contactos
      const isContact = await this.userRepository.isContact(
        senderIdResult.data,
        recipientIdResult.data
      );

      if (!isContact) {
        return err(DomainError.forbidden('Can only send messages to contacts. Add user to contacts first.'));
      }

      // 5. Crear entidad Message (validaciones de dominio)
      const messageResult = Message.create({
        senderId: input.senderId,
        recipientId: input.recipientId,
        content: input.content
      });

      if (!messageResult.success) {
        return err(messageResult.error);
      }

      // 6. Persistir mensaje en DB
      const saveResult = await this.messageRepository.save(messageResult.data);

      if (!saveResult.success) {
        return err(saveResult.error);
      }

      logger.info({ 
        messageId: messageResult.data.id.getValue(),
        senderId: input.senderId,
        recipientId: input.recipientId
      }, 'Message saved successfully');

      // ============================================================
      // 7. BIFURCACIÓN: Notificar a recipiente por SSE
      // ============================================================
      // AddNotificationUseCase → UserRepository.addNotification() → EventBus → SSEManager
      await this.addNotificationUseCase.execute(
        input.recipientId,
        {
          notificationType: 'NEW_MESSAGE', // Nuevo tipo
          message: 'notification.message.received', // i18n key
          actionUrl: `/messages/conversations/${input.senderId}`,
          sourceType: 'MESSAGING', // Nuevo source
          metadata: {
            messageId: messageResult.data.id.getValue(),
            senderId: input.senderId,
            senderName: senderResult.data.profile.businessName || 'Unknown',
            messagePreview: input.content.substring(0, 100), // Preview 100 chars
            conversationWith: input.senderId
          }
        }
      );

      logger.info({ 
        recipientId: input.recipientId,
        notificationType: 'NEW_MESSAGE'
      }, 'SSE notification dispatched to recipient');

      // 8. Retornar mensaje al sender (response HTTP)
      return ok(messageResult.data.toPublicInterface());

    } catch (error) {
      logger.error({ 
        error: error instanceof Error ? error.message : 'Unknown error',
        senderId: input.senderId,
        recipientId: input.recipientId
      }, 'Error sending message');

      return err(DomainError.create('INTERNAL_ERROR', 'Failed to send message'));
    }
  }
}
```

#### Puntos Críticos

**1. Validación de Contactos:**
```typescript
// Solo senderId debe tener a recipientId como contacto
// NO requiere contacto mutuo (decisión de diseño)
const isContact = await this.userRepository.isContact(
  senderIdResult.data,
  recipientIdResult.data
);
```

**2. Integración con SSE:**
```typescript
// Reutiliza AddNotificationUseCase existente
// NO crear nueva infraestructura SSE
await this.addNotificationUseCase.execute(
  input.recipientId,
  {
    notificationType: 'NEW_MESSAGE', // ← Nuevo tipo
    sourceType: 'MESSAGING',         // ← Nuevo source
    metadata: { /* datos del mensaje */ }
  }
);
```

**3. Fire-and-Forget de Notificación:**
```typescript
// AddNotificationUseCase es fire-and-forget (no lanza errores)
// Si SSE falla, el mensaje YA ESTÁ GUARDADO en DB
// Usuario puede ver el mensaje al refrescar
```

---

### 2. GetConversationHistoryUseCase

**Ubicación:** `apps/backend/src/application/comms/get-conversation-history.use-case.ts`

#### Responsabilidades

1. Validar formato de `userId` (logged) y `otherUserId`
2. Verificar que ambos usuarios existen
3. (Opcional) Validar relación de contacto
4. Obtener historial paginado con query bidireccional
5. Mapear `Message[]` → `IMessage[]`
6. Retornar resultado paginado

#### Implementación Base

```typescript
import { 
  UserId, 
  Result, 
  DomainError,
  ok,
  err,
  type IMessage
} from '@packages/domain';
import { MessageRepository, UserRepository } from '@packages/persistence';
import { logger } from '../../config/logger.config';
import type { ConversationHistoryQuery, ConversationHistoryResponse } from '@packages/contracts';

/**
 * Use Case: Get Conversation History
 * 
 * Responsabilidades:
 * 1. Validar usuarios existen
 * 2. Obtener historial paginado (query bidireccional)
 * 3. Mapear entidades a DTOs
 * 4. Retornar resultado con metadata de paginación
 * 
 * Nota: Permite ver historial aunque ya no sean contactos
 * (historial es inmutable, decisión de diseño)
 * 
 * Sprint #12 - Módulo 3: Messaging
 */
export class GetConversationHistoryUseCase {
  private messageRepository: MessageRepository;
  private userRepository: UserRepository;

  constructor() {
    this.messageRepository = new MessageRepository();
    this.userRepository = new UserRepository();
  }

  /**
   * Ejecuta el caso de uso de obtener historial
   * 
   * @param userId - Usuario autenticado (JWT)
   * @param otherUserId - Usuario de la conversación
   * @param query - Paginación (page, limit)
   * @returns Result<ConversationHistoryResponse, DomainError>
   */
  async execute(
    userId: string,
    otherUserId: string,
    query: ConversationHistoryQuery
  ): Promise<Result<ConversationHistoryResponse, DomainError>> {
    logger.info({ 
      userId, 
      otherUserId, 
      page: query.page,
      limit: query.limit
    }, 'Getting conversation history');

    try {
      // 1. Validar formato de IDs
      const userIdResult = UserId.create(userId);
      const otherUserIdResult = UserId.create(otherUserId);

      if (!userIdResult.success) {
        return err(DomainError.create('INVALID_INPUT', `Invalid user ID: ${userIdResult.error.message}`));
      }

      if (!otherUserIdResult.success) {
        return err(DomainError.create('INVALID_INPUT', `Invalid other user ID: ${otherUserIdResult.error.message}`));
      }

      // 2. Verificar que ambos usuarios existen
      const [userResult, otherUserResult] = await Promise.all([
        this.userRepository.findById(userIdResult.data),
        this.userRepository.findById(otherUserIdResult.data)
      ]);

      if (!userResult.success) {
        return err(DomainError.notFound('User not found'));
      }

      if (!otherUserResult.success) {
        return err(DomainError.notFound('Other user not found'));
      }

      // 3. (Opcional) Validar relación de contacto
      // Decisión: Permitir ver historial aunque ya no sean contactos
      // El historial es inmutable, no se pierde al remover contacto
      // Si quieres forzar contacto actual, descomentar:
      /*
      const isContact = await this.userRepository.isContact(
        userIdResult.data,
        otherUserIdResult.data
      );

      if (!isContact) {
        return err(DomainError.forbidden('Can only view conversations with contacts'));
      }
      */

      // 4. Obtener historial paginado (query bidireccional)
      const historyResult = await this.messageRepository.getConversationHistory(
        userIdResult.data,
        otherUserIdResult.data,
        {
          page: query.page || 1,
          limit: Math.min(query.limit || 20, 50) // Max 50 mensajes por página
        }
      );

      if (!historyResult.success) {
        return err(historyResult.error);
      }

      const data = historyResult.data;

      logger.info({ 
        userId, 
        otherUserId, 
        messagesCount: data.items.length,
        total: data.total,
        page: data.page
      }, 'Conversation history retrieved');

      // 5. Mapear entidades a DTOs (IMessage[])
      const messagesDTO: IMessage[] = data.items.map(msg => msg.toPublicInterface());

      // 6. Retornar con metadata de paginación
      const response: ConversationHistoryResponse = {
        messages: messagesDTO,
        total: data.total,
        page: data.page,
        limit: data.limit,
        totalPages: data.totalPages,
        otherUser: {
          id: otherUserId,
          profile: {
            businessName: otherUserResult.data.profile.businessName || 'Unknown'
          }
        }
      };

      return ok(response);

    } catch (error) {
      logger.error({ 
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
        otherUserId
      }, 'Error getting conversation history');

      return err(DomainError.create('INTERNAL_ERROR', 'Failed to get conversation history'));
    }
  }
}
```

#### Puntos Críticos

**1. Query Bidireccional:**
```typescript
// El repository debe buscar mensajes en ambas direcciones:
// - userId → otherUserId (mensajes enviados)
// - otherUserId → userId (mensajes recibidos)
// Ordenados por sentAt DESC (más recientes primero)
```

**2. Historial Histórico:**
```typescript
// Decisión de diseño: NO validar contacto actual
// Permite ver mensajes antiguos aunque ya no sean contactos
// Si quieres restringir, descomenta validación isContact
```

**3. Límite de Paginación:**
```typescript
// Max 50 mensajes por página (performance)
limit: Math.min(query.limit || 20, 50)
```

---

## 📦 Exports

**Ubicación:** `apps/backend/src/application/comms/index.ts`

```typescript
export { SendMessageUseCase } from './send-message.use-case';
export { GetConversationHistoryUseCase } from './get-conversation-history.use-case';
```

---

## ✅ Checklist de Implementación

### SendMessageUseCase
- [ ] Crear archivo `send-message.use-case.ts`
- [ ] Implementar validaciones de IDs
- [ ] Implementar validación de auto-mensaje
- [ ] Implementar validación de contacto
- [ ] Crear entidad `Message`
- [ ] Persistir con `messageRepository.save()`
- [ ] Integrar con `AddNotificationUseCase` para SSE
- [ ] Testing unitario

### GetConversationHistoryUseCase
- [ ] Crear archivo `get-conversation-history.use-case.ts`
- [ ] Implementar validaciones de IDs
- [ ] Implementar query bidireccional
- [ ] Mapear entidades a DTOs
- [ ] Agregar metadata de otherUser
- [ ] Testing unitario

### Integration Testing
- [ ] Usuario A envía mensaje a Usuario B (contacto)
- [ ] Verificar que B recibe notificación SSE
- [ ] Obtener historial de conversación
- [ ] Validar error: enviar a no-contacto
- [ ] Validar error: auto-mensaje
- [ ] Validar límite de 1000 chars

---

## 🔗 Dependencias

**Antes de implementar:**
- ✅ FASE 1 - Domain Layer (Message entity, MessageId VO, IMessageRepository)
- ✅ FASE 2 - Persistence Layer (MessageRepository implementado)
- ✅ FASE 3 - Contracts Layer (SendMessageRequest, ConversationHistoryResponse types)

**Después de implementar:**
- ⏳ FASE 5 - Interfaces Layer (MessageController llamará a estos use cases)

---

## 📚 Referencias

- [Plan General](./module-3-messaging-implementation-plan.md)
- [User Communication MVP](../features/user-communication-mvp.md) - Especificación completa
- [SSE Architecture](../Real-time-Communication-SSE-Architecture.md) - Sistema de notificaciones

---

**Documentado:** Enero 10, 2026  
**Estado:** Pendiente de implementación
