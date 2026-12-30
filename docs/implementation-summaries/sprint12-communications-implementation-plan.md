# 💬 Sprint #12 - Comunicación entre Usuarios: Plan de Implementación

**Fecha**: 5 Enero 2026  
**Sprint**: #12 (dom 4 ene → sáb 10 ene 2026)  
**Objetivo**: Sistema de descubrimiento de usuarios, gestión de contactos y mensajería básica 1-a-1

---

## 📋 Resumen Ejecutivo

### Decisión Principal: Refinamiento de Tareas Existentes

**Situación encontrada:**
- ✅ WBS tenía sección 9 "Comunicación entre Usuarios" con tareas 9.1, 9.2, 9.3
- ❌ Tareas muy genéricas ("Frontend + Backend" sin separación por capas)
- ❌ No seguían patrón establecido en sprints anteriores (Domain → Application → Presentation)
- ❌ Sprint Planning actual desalineado (tareas con nombres incorrectos, faltaba 9.3)
- ❌ Gantt completamente diferente (mostraba tareas de testing no relacionadas)

**Acción tomada:**
- ✅ **Expandir** tareas 9.1, 9.2, 9.3 en subtareas modulares (patrón probado en Sprints #9, #10, #11)
- ✅ Seguir arquitectura por capas: Domain/Contracts/Persistence → Application → Presentation
- ✅ Descope estratégico de 9.3c y 9.3d a Sprint #13 para ajustar capacidad
- ✅ Actualizar Sprint Planning y Gantt con secuencia lógica de implementación

---

## 🎯 Feature Overview

### Módulo 1: User Discovery (9.1)
**Objetivo:** Descubrir usuarios registrados en la plataforma para agregarlos como contactos.

**Tareas:**
- **9.1a** (2hs): Domain + Contracts + Persistence
  - UserDirectoryDTO para exponer datos públicos
  - UserRepository.findPublicProfiles() con paginación y filtros
  - Excluir datos sensibles (passwords, emails completos)
- **9.1b** (3hs): Application Layer Backend
  - GetUserDirectoryUseCase con lógica de paginación
  - GET /users/directory?page=1&limit=20&role=cliente&search=palabra
  - Response paginado con hasMore flag
- **9.1c** (3hs): Frontend UI + Integration
  - UserDiscoveryScreen con lista paginada
  - Búsqueda debounced (500ms), filtro por rol
  - Botón "Agregar contacto" (integra con 9.2b)

**Total Módulo 1:** 8hs

### Módulo 2: Contact Management (9.2)
**Objetivo:** Gestionar lista personal de contactos (agenda).

**Tareas:**
- **9.2a** (3hs): Domain + Contracts + Persistence
  - Contact como subdocumento en User: {userId, addedAt}
  - User.contacts[] array con índice en userId
  - UserRepository: addContact(), removeContact(), getContacts()
- **9.2b** (4hs): Application Layer Backend
  - 3 Use Cases: Add, Remove, Get (con populate de datos)
  - POST/DELETE /users/me/contacts/:contactId, GET /users/me/contacts
  - Validaciones: no duplicados, no agregarse a sí mismo, límite 100
- **9.2c** (4hs): Frontend UI + Integration
  - MyContactsScreen con lista de contactos
  - Acciones: "Enviar mensaje", "Eliminar" (confirmación)
  - Hooks con optimistic updates
  - Acceso desde múltiples lugares (menú, floating button)

**Total Módulo 2:** 11hs

### Módulo 3: Messaging (9.3)
**Objetivo:** Chat básico 1-a-1 entre contactos.

**Tareas Sprint #12:**
- **9.3a** (4hs): Domain + Contracts + Persistence
  - Message como entidad independiente: {fromUserId, toUserId, content, sentAt, wasRead}
  - Índices compuestos para queries eficientes
  - MessageRepository: create, findConversation, markAsRead, getUnreadCount
  - Validación: content máx 500 caracteres
- **9.3b** (5hs): Application Layer Backend
  - 4 Use Cases: Send, GetConversation, GetConversationsList, MarkAsRead
  - POST /messages, GET /conversations, GET /conversations/:contactUserId
  - Validación: usuarios deben ser contactos (al menos unidireccionalmente)
  - Paginación: 50 mensajes por página

**Tareas Sprint #13 (descope):**
- **9.3c** (5hs): Frontend UI - Chat Components
  - ChatScreen, ConversationList, MessageList, MessageInput, MessageItem
  - Estilos: burbujas diferenciadas, timestamps relativos
  - Scroll automático, contador caracteres 0/500
- **9.3d** (4hs): Frontend Integration + Polling
  - Hooks con polling: 30s para lista, 10s para chat abierto
  - Optimistic updates, mark as read automático
  - Badge unread count en navigation bar

**Total Módulo 3 (Sprint #12):** 9hs  
**Total Módulo 3 (completo):** 18hs

---

## 🏗️ Arquitectura y Patrones

### Patrón Subdocumento vs Entidad Independiente

**Contact (Subdocumento en User):**
- ✅ **Por qué subdocumento:** Contactos son propiedad exclusiva del usuario, no se consultan independientemente
- ✅ **Patrón probado:** Usado en Notification (Sprint #9), MaintenanceAlarm (Sprint #11)
- ✅ **Performance:** Un solo query para usuario + contactos
- ✅ **Simplicidad:** No requiere joins complejos

**Message (Entidad Independiente):**
- ✅ **Por qué independiente:** Mensajes se consultan entre múltiples usuarios (conversaciones)
- ✅ **Queries complejas:** Necesita índices compuestos {fromUserId, toUserId, sentAt}
- ✅ **Escalabilidad:** Permite sharding futuro si crece el volumen
- ✅ **Paginación:** Facilita consultas de conversaciones con límites

### Patrón de Polling (Reutilizado de Sprint #9)

```typescript
// Patrón establecido en Sprint #9 (Notifications)
const { data: conversations } = useQuery({
  queryKey: ['conversations'],
  queryFn: getConversations,
  refetchInterval: 30000, // 30 segundos para lista de conversaciones
});

// Polling más frecuente cuando chat está abierto
const { data: messages } = useQuery({
  queryKey: ['conversation', contactUserId],
  queryFn: () => getConversation(contactUserId),
  refetchInterval: 10000, // 10 segundos para mensajes activos
  enabled: isChatOpen,
});
```

**Ventajas:**
- ✅ Simple y probado (no requiere WebSockets para MVP)
- ✅ Balance entre realtime y performance
- ✅ Fácil de testear y debuggear

### Relación Unidireccional de Contactos

**Decisión:** Usuario A puede agregar a B sin aceptación mutua.

**Justificación:**
- ✅ **Simplicidad MVP:** No requiere sistema de "solicitudes de amistad"
- ✅ **UX directa:** Agregar contacto es inmediato (como seguir en redes sociales)
- ✅ **Escalabilidad:** Permite mensajería incluso si B no agregó a A
- ⚠️ **Trade-off:** B puede recibir mensajes de A sin haberlo agregado (mitigado con validación de contactos en 9.3b)

---

## 📊 Comparativa: Antes vs Después del Refinamiento

| Aspecto | ❌ Antes (WBS genérico) | ✅ Después (Refinado) |
|---------|-------------------------|----------------------|
| **Separación por capas** | No especificada | Domain → Application → Presentation |
| **Tareas totales** | 3 tareas monolíticas | 10 subtareas modulares |
| **Estimación total** | 26hs (8+6+12) | 28hs backend (Sprint #12) + 9hs frontend (Sprint #13) |
| **Claridad técnica** | "Frontend + Backend" vago | Contratos, Use Cases, Endpoints, Componentes especificados |
| **Testabilidad** | No clara | Cada capa testeable independientemente |
| **Dependencias** | Genéricas (9.1→9.2→9.3) | Explícitas entre subtareas |
| **Patrón arquitectónico** | No especificado | Subdocumento (Contact) vs Independiente (Message) justificado |
| **Descope strategy** | No contemplado | 9.3c y 9.3d movidos a Sprint #13 (ajuste de capacidad) |

---

## 🔄 Secuencia de Implementación (Sprint #12)

### Día 1 (Domingo 4 ene) - Setup + Overhead
- ✅ 20.1 Reporte Académico Sprint #11 (5hs)
- ✅ 20.2 Demo/UAT Sprint #11 (1.5hs)
- ✅ 20.3 Sprint Planning (1.3hs)
- ✅ 21.2 Tutorías (1hs)

### Días 2-3 (Lunes 5 - Martes 6) - User Discovery Backend
- ✅ **9.1a** Domain + Contracts UserDirectory (2hs)
  - UserDirectoryDTO, UserDirectoryQueryDTO
  - UserRepository.findPublicProfiles()
- ✅ **9.1b** Application Backend UserDirectory (3hs)
  - GetUserDirectoryUseCase
  - GET /users/directory con paginación

### Días 3-4 (Martes 6 - Miércoles 7) - Contact Management Backend
- ✅ **9.2a** Domain + Contracts Contacts (3hs)
  - Contact subdocumento en User
  - UserRepository: add/remove/getContacts
- ✅ **9.2b** Application Backend Contacts (4hs)
  - 3 Use Cases: Add, Remove, Get
  - POST/DELETE/GET /users/me/contacts

### Días 4-5 (Miércoles 7 - Jueves 8) - Frontend Contacts
- ✅ **9.1c** Frontend UserDiscovery (3hs)
  - UserDiscoveryScreen, búsqueda, filtros
  - Integración con 9.2b (agregar contacto)
- ✅ **9.2c** Frontend MyContacts (4hs)
  - MyContactsScreen, acciones (mensaje, eliminar)
  - Hooks con optimistic updates

### Días 5-6 (Jueves 8 - Viernes 9) - Messaging Backend
- ✅ **9.3a** Domain + Contracts Messages (4hs)
  - Message entity, índices compuestos
  - MessageRepository con métodos CRUD
- ✅ **9.3b** Application Backend Messages (5hs)
  - 4 Use Cases: Send, GetConversation, GetList, MarkRead
  - POST /messages, GET /conversations

### Día 7 (Sábado 10 ene) - Testing & Buffer
- Testing integración backend con Postman/Swagger
- Validación de flujos: descubrir → agregar → mensajear
- Buffer para ajustes y documentación

---

## 📈 Estimaciones y Capacidad

### Sprint #12 (Comunicación - Backend + Contacts UI)
| Categoría | Horas Estimadas | Porcentaje |
|-----------|-----------------|------------|
| Documentación | 5hs | 12.9% |
| Desarrollo | 28hs | 72.2% |
| Capacitación | 1hs | 2.6% |
| Gestión | 2.8hs | 7.2% |
| QA | 0hs | 0% |
| **TOTAL** | **36.8hs** | **100%** |

**Buffer:** -3.8hs ⚠️ (sprint ajustado, requiere disciplina)  
**Capacidad:** 35hs disponibles

**Descope aplicado:**
- 9.3c Chat UI Components (5hs) → Sprint #13
- 9.3d Chat Integration + Polling (4hs) → Sprint #13
- **Total descope:** 9hs liberadas

### Sprint #13 (Chat UI + Testing)
| Categoría | Horas Estimadas | Porcentaje |
|-----------|-----------------|------------|
| Documentación | 5hs | 14.0% |
| Desarrollo | 17hs (9hs chat + 8hs deploy) | 47.5% |
| QA | 10hs | 27.9% |
| Capacitación | 1hs | 2.8% |
| Gestión | 2.8hs | 7.8% |
| **TOTAL** | **35.8hs** | **100%** |

**Buffer:** -0.8hs ⚠️ (sprint ajustado)

---

## 🎯 Definition of Done (Sprint #12)

### Backend (9.1a, 9.1b, 9.2a, 9.2b, 9.3a, 9.3b)
- [ ] Todos los contratos Zod definidos y compartidos (packages/contracts)
- [ ] Schemas Mongoose con índices apropiados
- [ ] Repositories con métodos testeados (unit tests con mocks)
- [ ] Use Cases implementados con validaciones de negocio
- [ ] Controllers con endpoints REST documentados (comentarios JSDoc)
- [ ] Validaciones: usuario no puede agregarse, límite 100 contactos, mensaje máx 500 chars
- [ ] Manejo de errores: 400, 404, 409 según caso
- [ ] Testing con Postman/Swagger: todos los endpoints funcionando

### Frontend (9.1c, 9.2c)
- [ ] Componentes UI implementados con ShadCN UI
- [ ] Hooks con TanStack Query (cache + refetch)
- [ ] Optimistic updates en agregar/eliminar contacto
- [ ] Estados: loading, empty, error con retry
- [ ] Navegación: UserDiscovery ↔ MyContacts funcional
- [ ] Debounce en búsqueda (500ms)
- [ ] Paginación infinita o "Cargar más"
- [ ] Toast notifications en acciones exitosas/fallidas
- [ ] Responsive design (móvil y desktop)

### Integration
- [ ] Flujo completo: Descubrir usuario → Agregar contacto → Ver en "Mis Contactos"
- [ ] Flujo completo: Agregar contacto → Botón "Mensaje" → Preparado para chat (Sprint #13)
- [ ] Caché invalidación correcta (agregar contacto actualiza listas)
- [ ] Verificación anti-duplicados funcionando (botón deshabilitado si ya es contacto)

### Documentation
- [ ] README con instrucciones de setup (si nuevas dependencias)
- [ ] Endpoints documentados en código (JSDoc para Swagger futuro)
- [ ] Diagramas de flujo actualizados (si aplica)

---

## 🚨 Riesgos y Mitigaciones

### Riesgo 1: Buffer Negativo (-3.8hs)
**Probabilidad:** Alta  
**Impacto:** Alto

**Mitigaciones:**
- ✅ Descope de 9.3c y 9.3d a Sprint #13 reduce presión
- ✅ Backend primero permite testing temprano sin depender de UI
- ✅ Descope opcional adicional: diferir 9.3 completo y enfocarse solo en Discovery + Contacts (22hs, con buffer positivo)

### Riesgo 2: Dependencias Encadenadas
**Descripción:** 9.2 depende de 9.1, 9.3 depende de 9.2

**Mitigaciones:**
- ✅ Orden secuencial claro en Sprint Planning y Gantt
- ✅ Subtareas modulares permiten testing independiente de cada capa
- ✅ Backend completo antes de frontend permite desarrollo paralelo potencial

### Riesgo 3: Primera Implementación de Chat
**Descripción:** Funcionalidad nueva, puede requerir refinamiento UX

**Mitigaciones:**
- ✅ MVP approach: sin features avanzadas (grupos, multimedia, typing)
- ✅ Polling simple (patrón probado en Sprint #9)
- ✅ Validar con cliente relación unidireccional de contactos antes de Sprint #13
- ✅ Sprint #13 completa UI con buffer para ajustes

### Riesgo 4: Validación de Contactos para Mensajería
**Descripción:** ¿Puede A enviar mensaje a B si B no agregó a A?

**Mitigación:**
- ✅ **Decisión arquitectónica:** En 9.3b, validar que AL MENOS sender tenga a receiver como contacto
- ✅ Esto permite mensajería sin esperar reciprocidad
- ✅ En Sprint #13, validar con cliente si es comportamiento aceptable
- ✅ Alternativa: cambiar a validación bidireccional si cliente lo requiere (change simple en 9.3b)

---

## 📚 Referencias y Patrones Reutilizados

### Sprint #9 (Notifications) - Patrón de Polling
- ✅ Polling con TanStack Query (refetchInterval)
- ✅ Observer pattern para detección de cambios
- ✅ Toast notifications en eventos nuevos
- ✅ Badge unread count en navigation bar

**Aplicación en Sprint #12:**
- Polling 30s para conversation list
- Polling 10s para chat abierto (Sprint #13)
- Badge unread messages (Sprint #13)

### Sprint #10 (MachineEvents) - Patrón de Subdocumento
- ✅ Subdocumento en entidad padre (Machine.eventsHistory[])
- ✅ Índices para búsquedas eficientes
- ✅ Repository methods: add, get, remove

**Aplicación en Sprint #12:**
- Contact subdocumento en User.contacts[]
- Índice en Contact.userId
- UserRepository: addContact, removeContact, getContacts

### Sprint #11 (MaintenanceAlarms) - Patrón Use Cases + CronJob
- ✅ Separación lógica: Use Cases (negocio) vs Infrastructure (cron)
- ✅ Validaciones en capa de aplicación
- ✅ Testing con mocks

**Aplicación en Sprint #12:**
- Validaciones de negocio en Use Cases (no duplicados, límite contactos, usuarios como contactos)
- Testing independiente por capa

---

## ✅ Checklist de Tareas Actualizadas

### WBS.md
- [x] Tarea 9.1 expandida en 9.1a, 9.1b, 9.1c
- [x] Tarea 9.2 expandida en 9.2a, 9.2b, 9.2c
- [x] Tarea 9.3 expandida en 9.3a, 9.3b, 9.3c, 9.3d
- [x] Dependencias actualizadas
- [x] Estimaciones PERT agregadas
- [x] Descripción técnica detallada por subtarea

### SprintsPlanning.md
- [x] Sprint #12 actualizado con tareas 9.1a-9.3b (12 tareas)
- [x] Objetivo corregido: "Comunicación entre Usuarios"
- [x] Totales recalculados: 38.8hs estimadas, -3.8hs buffer
- [x] Distribución por categoría actualizada
- [x] Notas del sprint con fortalezas, riesgos, consideraciones técnicas
- [x] Dependencias críticas listadas
- [x] Sprint #13 actualizado con tareas 9.3c, 9.3d + testing

### SprintsGantts.md
- [x] Sprint #12 Gantt actualizado con secuencia lógica
- [x] Título: "Comunicación entre Usuarios"
- [x] Tareas ordenadas según dependencias
- [x] Duraciones en días (horas/5)
- [x] Milestone "Cierre Sprint 12"

---

## 🎯 Resultado Final

**Documentación coherente y alineada:**
- ✅ WBS con tareas modulares siguiendo patrón arquitectónico establecido
- ✅ Sprint Planning con objetivo claro y tareas accionables
- ✅ Sprint Gantt con secuencia lógica de implementación
- ✅ Descope estratégico documentado (9.3c, 9.3d → Sprint #13)
- ✅ MVP approach mantenido (sin over-engineering)
- ✅ Reutilización de patrones probados (subdocumento, polling, Use Cases)

**Ready para ejecución:**
- El equipo puede comenzar Sprint #12 con claridad sobre qué implementar y en qué orden
- Las dependencias están explícitas
- Los riesgos están identificados con mitigaciones
- El descope está documentado y justificado
- Sprint #13 preparado para completar la feature

---

**Autor:** GitHub Copilot  
**Fecha:** 5 Enero 2026  
**Estado:** ✅ Documentado y listo para ejecución
