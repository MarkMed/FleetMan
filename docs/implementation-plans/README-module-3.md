# Módulo 3: Messaging - Índice de Documentación

**Sprint:** #12 - User Communication System  
**Fecha:** Enero 10, 2026

---

## 📚 Documentos Disponibles

### 🎯 Plan Principal

**[module-3-messaging-implementation-plan.md](./module-3-messaging-implementation-plan.md)**
- Overview completo del Módulo 3
- Problema crítico identificado (y resuelto)
- Fases de implementación 1-7
- Archivos relacionados
- Referencias y decisiones de diseño

---

### 🔍 Análisis Técnico

**[module-3-sse-system-analysis.md](./module-3-sse-system-analysis.md)**
- Análisis del sistema SSE existente
- Arquitectura EventBus → SSEManager
- ¿Hay bug de singleton? (NO)
- Flujo actual de notificaciones
- Plan para reutilizar infraestructura

---

### 📝 Guías de Implementación por Fase

#### FASE 1: Domain Layer
**Ubicación:** `module-3-phase-1-domain.md` *(pendiente)*
- MessageId Value Object
- Message Entity
- IMessage Interface
- IMessageRepository Port

#### FASE 2: Persistence Layer
**Ubicación:** `module-3-phase-2-persistence.md` *(pendiente)*
- MessageModel Schema
- Índices de MongoDB
- MessageRepository Implementation

#### FASE 3: Contracts Layer
**Ubicación:** `module-3-phase-3-contracts.md` *(pendiente)*
- Zod Schemas (Request, Response)
- Type exports

#### FASE 4: Application Layer
**[module-3-phase-4-application.md](./module-3-phase-4-application.md)** ✅
- SendMessageUseCase
- GetConversationHistoryUseCase
- Integración con SSE

#### FASE 5: Interfaces Layer
**Ubicación:** `module-3-phase-5-interfaces.md` *(pendiente)*
- MessageController
- message.routes.ts
- Montar router

#### FASE 6: Frontend Integration
**Ubicación:** `module-3-phase-6-frontend.md` *(pendiente)*
- Extender useNotificationObserver
- Components (ChatScreen, ConversationList)
- Services y Hooks

#### FASE 7: Testing E2E
**Ubicación:** `module-3-phase-7-testing.md` *(pendiente)*
- Test cases
- Escenarios de validación

---

### 🔧 Documentos Opcionales (POST-MVP)

**Singleton Refactor (Opcional)**
**Ubicación:** `module-3-singleton-refactor.md` *(no necesario para MVP)*
- Consolidación de NotificationService
- Patrón singleton clásico
- Refactoring de use cases

---

## 🚀 Orden de Lectura Recomendado

### Para Implementadores

1. **Leer primero:**
   - [module-3-messaging-implementation-plan.md](./module-3-messaging-implementation-plan.md) - Contexto completo
   - [module-3-sse-system-analysis.md](./module-3-sse-system-analysis.md) - Entender sistema actual

2. **Implementar en orden:**
   - FASE 1: Domain Layer
   - FASE 2: Persistence Layer
   - FASE 3: Contracts Layer
   - FASE 4: Application Layer ← [Guía disponible](./module-3-phase-4-application.md)
   - FASE 5: Interfaces Layer
   - FASE 6: Frontend Integration
   - FASE 7: Testing E2E

### Para Revisores

1. [module-3-sse-system-analysis.md](./module-3-sse-system-analysis.md) - Validar que no hay bugs
2. [module-3-messaging-implementation-plan.md](./module-3-messaging-implementation-plan.md) - Revisar decisiones de diseño
3. [module-3-phase-4-application.md](./module-3-phase-4-application.md) - Revisar lógica de negocio crítica

---

## 📋 Estado de Documentación

| Documento | Estado | Prioridad |
|-----------|--------|-----------|
| Plan Principal | ✅ Completo | Alta |
| SSE System Analysis | ✅ Completo | Alta |
| FASE 1 - Domain | ⏳ Pendiente | Alta |
| FASE 2 - Persistence | ⏳ Pendiente | Alta |
| FASE 3 - Contracts | ⏳ Pendiente | Alta |
| FASE 4 - Application | ✅ Completo | Alta |
| FASE 5 - Interfaces | ⏳ Pendiente | Alta |
| FASE 6 - Frontend | ⏳ Pendiente | Alta |
| FASE 7 - Testing | ⏳ Pendiente | Media |
| Singleton Refactor | ⏳ Pendiente | Baja (POST-MVP) |

---

## 🔗 Referencias Externas

**Documentación relacionada:**
- [Real-time Communication SSE Architecture](../Real-time-Communication-SSE-Architecture.md) - Arquitectura completa SSE
- [User Communication MVP](../features/user-communication-mvp.md) - Especificación original
- [Contact Management Implementation](../features/user-communication-mvp.md#módulo-2) - Módulo 2 completado

**Archivos de código existentes:**
- `apps/backend/src/infrastructure/events/event-bus.ts` - Singleton pub/sub
- `apps/backend/src/infrastructure/events/sse-manager.ts` - SSE connection manager
- `apps/backend/src/application/notifications/add-notification.use-case.ts` - Pattern a seguir
- `apps/frontend/src/hooks/useNotificationObserver.ts` - Cliente SSE

---

## 💡 Notas para Otros Bots

### Contexto Importante

1. **NO hay bug de singleton** - Sistema actual funciona correctamente
2. **Reutilizar infraestructura SSE** - No crear nueva
3. **Patrón a seguir:** AddNotificationUseCase → EventBus → SSEManager
4. **Validación crítica:** Solo mensajes entre contactos
5. **Fire-and-forget:** Notificaciones SSE no deben bloquear

### Decisiones de Diseño Tomadas

- ✅ Validación de contactos: Solo senderId debe tener a recipientId (no mutuo)
- ✅ Historial histórico: Permitir ver mensajes aunque ya no sean contactos
- ✅ Rate limiting: POST-MVP
- ✅ Logs: Solo metadata, NO content (GDPR)

### Preguntas Resueltas

**Q: ¿Necesitamos refactoring de singleton?**
A: NO. Sistema actual funciona. EventBus y SSEManager YA son singletons.

**Q: ¿Cómo notificar mensajes en tiempo real?**
A: Reutilizar AddNotificationUseCase con tipo 'NEW_MESSAGE'.

**Q: ¿WebSockets o SSE?**
A: SSE (ya implementado, suficiente para MVP).

---

**Última actualización:** Enero 10, 2026  
**Próxima acción:** Implementar FASE 1 (Domain Layer)
