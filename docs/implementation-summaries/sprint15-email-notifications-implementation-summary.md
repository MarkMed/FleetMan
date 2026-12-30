# Sprint #15 Task 8.7: Email Notification System - Implementation Summary

**Fecha:** 2026-01-29  
**Status:** ✅ COMPLETED

---

## 📋 Resumen de Implementación

### Objetivo
Extender el sistema de notificaciones existente para enviar emails automáticos cuando se generan eventos importantes (machine events, maintenance alarms, etc.), respetando las preferencias del usuario y aplicando rate limiting.

---

## 🏗️ Cambios Implementados

### 1. **User Entity Extension** ✅
**Archivos modificados:**
- `packages/domain/src/models/index.ts`
- `packages/persistence/src/models/user.model.ts`

**Cambios:**
```typescript
// IUserProfile interface
export interface IUserProfile {
  readonly phone?: string;
  readonly companyName?: string;
  readonly address?: string;
  readonly bio?: string;
  readonly tags?: readonly string[];
  readonly emailNotifications?: boolean; // 🆕 Sprint #15 Task 8.7
}

// MongoDB Schema
profile: {
  // ... existing fields ...
  emailNotifications: {
    type: Boolean,
    default: true // Opt-out approach: usuarios reciben emails por defecto
  }
}
```

**Decisión de diseño:**
- **Opt-out approach**: Por defecto `true`, usuarios pueden desactivar desde su perfil
- **Retrocompatibilidad**: Usuarios existentes tendrán `emailNotifications: true` por defecto
- **Sin migración requerida**: MongoDB aplica default automáticamente

---

### 2. **Email Template Creation** ✅
**Archivo creado:**
- `apps/backend/src/templates/notification.hbs`

**Features del template:**
- ✅ Diseño responsive (mobile-friendly)
- ✅ Iconos dinámicos según `notificationType` (✓ success, ⚠ warning, ✕ error, 💬 new_message, ℹ info)
- ✅ Colores dinámicos según tipo de notificación
- ✅ Metadata interpolation (machineName, eventTitle, senderName, responsibleName, preview)
- ✅ CTA button condicional (si `actionUrl` existe)
- ✅ Footer con link a preferencias de usuario
- ✅ Aviso legal y unsubscribe guidance

**Paleta de colores:**
| Tipo | Background | Border | Button |
|------|-----------|--------|--------|
| `success` | `#d1fae5` | `#10b981` | `#10b981` |
| `warning` | `#fef3c7` | `#f59e0b` | `#f59e0b` |
| `error` | `#fee2e2` | `#ef4444` | `#ef4444` |
| `new_message` | `#dbeafe` | `#3b82f6` | `#3b82f6` |
| `info` | `#dbeafe` | `#3b82f6` | `#3b82f6` |

---

### 3. **AddNotificationUseCase Enhancement** ✅
**Archivo modificado:**
- `apps/backend/src/application/notifications/add-notification.use-case.ts`

**Nuevas dependencias:**
```typescript
import path from 'path';
import { config } from '../../config/env.config';
import { EmailService, NodemailerTransport, EmailTemplateService } from '@packages/infra';
```

**Nuevos métodos:**
1. `sendEmailNotification()` - Envía email si usuario tiene preferencia activada
2. `checkRateLimit()` - Verifica límite de 5 emails/hora
3. `recordEmailSent()` - Registra timestamp para rate limiting
4. `getNotificationColors()` - Retorna colores según notificationType
5. `getEmailSubject()` - Genera subject dinámico del email

**Flujo actualizado:**
```
1. Validar userId
2. Decidir persistencia (MESSAGING = ephemeral, otros = persistent)
3. [IF persistent] Persistir en DB
4. ALWAYS: Emitir evento SSE
5. 🆕 IF sourceType !== 'MESSAGING':
   - Verificar emailNotifications === true
   - Verificar rate limit (5 emails/hora)
   - Enviar email (fire-and-forget)
```

**Rate Limiting:**
- **Límite:** 5 emails por hora por usuario
- **Storage:** In-memory `Map<userId, timestamp[]>` (TODO: migrar a Redis)
- **Window:** 1 hora (3600000 ms)
- **Cleanup:** Automático al verificar límite (filtra timestamps antiguos)

**Reglas de envío:**
```typescript
// ✅ Casos donde SE ENVÍA email:
- sourceType: 'EVENT' | 'QUICKCHECK' | 'MAINTENANCE' | 'SYSTEM'
- user.profile.emailNotifications === true (o undefined - default)
- Rate limit: < 5 emails en última hora

// ❌ Casos donde NO SE ENVÍA email:
- sourceType: 'MESSAGING' (notificaciones efímeras, solo SSE)
- user.profile.emailNotifications === false
- Rate limit excedido (> 5 emails en última hora)
- Usuario no encontrado (silent fail)
- Error en EmailService (silent fail, logged)
```

---

## 🧪 Testing

### Test Manual: Caso 1 - Machine Event Notification
**Escenario:** Crear evento de máquina y verificar email recibido

**Prerequisitos:**
1. Backend corriendo: `npm run dev` (puerto 3001)
2. Usuario existente en DB con email válido (ej: `pepito@logistic.com`)
3. Máquina existente asociada al usuario
4. Mailtrap configurado en `.env`

**Pasos:**
```bash
# 1. Login como usuario CLIENT
POST http://localhost:3001/api/v1/auth/login
{
  "email": "pepito@logistic.com",
  "password": "Pepito123!!"
}
# Copiar accessToken del response

# 2. Crear evento de máquina (dispara notificación)
POST http://localhost:3001/api/v1/machines/{machineId}/events
Authorization: Bearer {accessToken}
{
  "typeId": "evt_type_breakdown",
  "title": "Motor sobrecalentado - Requiere revisión urgente",
  "description": "Temperatura del motor alcanzó 95°C durante operación",
  "metadata": {
    "temperature": 95,
    "severity": "high"
  }
}

# 3. Verificar en Mailtrap inbox
# - Subject: "[EVENT] Motor sobrecalentado - Requiere revisión urgente"
# - Icono: ✕ rojo (error type)
# - Metadata: Máquina name, eventTitle
# - CTA button: "Ver detalles" → /machines/{machineId}/events/
```

**Expected Results:**
- ✅ Evento creado exitosamente (status 201)
- ✅ Notificación persistida en user.notifications array
- ✅ SSE emitido a usuarios conectados
- ✅ Email enviado a Mailtrap inbox
- ✅ Logs: `📧 Email notification sent successfully`

---

### Test Manual: Caso 2 - Rate Limiting
**Escenario:** Verificar que rate limiting funciona correctamente

**Pasos:**
```bash
# Crear 6 eventos de máquina en rápida sucesión (< 1 hora)
for i in 1..6:
  POST /api/v1/machines/{machineId}/events
  # ... (mismos headers y body)
```

**Expected Results:**
- ✅ Primeros 5 emails enviados exitosamente
- ✅ 6to email bloqueado por rate limit
- ✅ Log: `Email rate limit exceeded (skipping email)`
- ✅ Notificaciones SSE y DB siguen funcionando (rate limit solo afecta emails)

---

### Test Manual: Caso 3 - User Opt-out
**Escenario:** Usuario desactiva notificaciones por email

**Prerequisitos:**
1. Actualizar usuario en MongoDB directamente (API de perfil aún no existe)

```javascript
// MongoDB Shell or Compass
db.users.updateOne(
  { email: "pepito@logistic.com" },
  { $set: { "profile.emailNotifications": false } }
)
```

**Pasos:**
```bash
# Crear evento de máquina
POST /api/v1/machines/{machineId}/events
# ... (mismos parámetros que Caso 1)
```

**Expected Results:**
- ✅ Evento creado exitosamente
- ✅ Notificación persistida en DB
- ✅ SSE emitido correctamente
- ❌ Email NO enviado
- ✅ Log: `Skipping email notification (user preference)`

---

### Test Manual: Caso 4 - MESSAGING Notifications (Ephemeral)
**Escenario:** Enviar mensaje entre usuarios (no debe enviar email)

**Pasos:**
```bash
# Enviar mensaje privado
POST http://localhost:3001/api/v1/comms/messages
Authorization: Bearer {accessToken}
{
  "recipientId": "user_abc_123",
  "content": "Hola, necesito ayuda con una máquina"
}
```

**Expected Results:**
- ✅ Mensaje enviado exitosamente
- ✅ Notificación efímera creada (sourceType: 'MESSAGING')
- ✅ SSE emitido al destinatario
- ❌ Email NO enviado (MESSAGING es solo real-time)
- ✅ Log: `Skipping DB persistence for ephemeral notification`

---

## 📊 Métricas y Monitoreo

### Logs clave a observar:
```typescript
// Email enviado exitosamente
[INFO] 📧 Email notification sent successfully
  userId: "user_xxx"
  email: "pepito@logistic.com"
  notificationType: "info"
  sourceType: "EVENT"

// Rate limit excedido
[WARN] Email rate limit exceeded (skipping email)
  userId: "user_xxx"
  limit: 5
  windowHours: 1

// Usuario opted out
[DEBUG] Skipping email notification (user preference)
  userId: "user_xxx"
  reason: "User opted out of email notifications"

// Error enviando email (non-blocking)
[WARN] ⚠️ Failed to send email notification (non-blocking)
  userId: "user_xxx"
  error: "SMTP connection timeout"
  notificationType: "info"
  sourceType: "EVENT"
```

---

## 🚀 Deployment Checklist

### Variables de entorno requeridas:
```env
# SMTP Configuration (Mailtrap for dev, SendGrid/Postmark for prod)
SMTP_HOST=sandbox.smtp.mailtrap.io
SMTP_PORT=2525
SMTP_SECURE=false
SMTP_USER=97cba8274694c2
SMTP_PASS=b58f381fe5991b
EMAIL_FROM=noreply@fleetman.com

# App base URL (para links en emails)
APP_BASE_URL=http://localhost:5173  # Dev
APP_BASE_URL=https://fleetman.app    # Prod
```

### Azure Deployment:
Ya configurado en `.github/workflows/azure-container-deploy.yml`:
```yaml
SMTP_HOST="live.smtp.mailtrap.io"
SMTP_PORT="587"
SMTP_SECURE="false"
SMTP_USER="${{ secrets.SMTP_USER }}"
SMTP_PASS="${{ secrets.SMTP_PASS }}"
EMAIL_FROM="noreply@fleetman.com"
APP_BASE_URL="https://gentle-meadow-0e3923810.azurestaticapps.net"
```

### GitHub Secrets requeridos:
- ✅ `SMTP_USER` (ya configurado)
- ✅ `SMTP_PASS` (ya configurado)

---

## 🔮 Future Improvements (Comentados en código)

### High Priority:
1. **Migrar rate limiting a Redis** - In-memory Map no escala horizontalmente
2. **Email digest emails** - Agrupar notificaciones diarias/semanales
3. **Unsubscribe management** - Link de baja con un click (sin login)
4. **Email metrics** - Track open rate, click-through rate, bounces

### Medium Priority:
5. **Rich email content** - Imágenes de máquinas, gráficos inline
6. **Email localization (i18n)** - Enviar en idioma preferido del usuario
7. **A/B testing templates** - Optimizar engagement

### Low Priority:
8. **Email templates per sourceType** - Templates específicos para QUICKCHECK, MAINTENANCE, etc.
9. **Advanced metadata interpolation** - Tablas, listas, timelines
10. **Dark mode emails** - Soporte para clientes con tema oscuro

---

## 📚 Archivos Modificados/Creados

### Domain Layer:
- ✅ `packages/domain/src/models/index.ts` (IUserProfile interface)

### Persistence Layer:
- ✅ `packages/persistence/src/models/user.model.ts` (MongoDB schema)

### Application Layer:
- ✅ `apps/backend/src/application/notifications/add-notification.use-case.ts`

### Templates:
- ✅ `apps/backend/src/templates/notification.hbs` (nuevo)

### No Changes Required:
- ✅ `apps/backend/src/config/env.config.ts` (APP_BASE_URL ya existía)
- ✅ `packages/infra/src/email/*` (EmailService reutilizado)

---

## ✅ Definition of Done Checklist

- [x] User entity extended with `emailNotifications` field
- [x] MongoDB schema updated with default value `true`
- [x] Email template created with dynamic styling
- [x] EmailService integrated in AddNotificationUseCase
- [x] Rate limiting implemented (5 emails/hour)
- [x] MESSAGING notifications excluded from emails
- [x] Fire-and-forget pattern maintained (errors don't break flow)
- [x] Comprehensive logging added
- [x] TypeScript compilation successful
- [x] No breaking changes to existing functionality
- [x] TODOs documented for future improvements
- [ ] Manual testing completed (pending user execution)
- [ ] Backend deployed to Azure (pending merge to main)

---

## 🎯 Next Steps

### Immediate (Sprint #15):
1. **Manual testing:** Ejecutar test cases 1-4 documentados arriba
2. **UI Integration (Task 8.7 Frontend):**
   - Agregar toggle "Email notifications" en ProfileScreen/SettingsScreen
   - Endpoint PUT `/api/v1/users/me/profile` para actualizar preferencias
3. **Monitoring:** Configurar alertas si rate de emails fallidos > 10%

### Future Sprints:
1. **Sprint #16:** Implementar digest emails (batch notifications)
2. **Sprint #17:** Migrar rate limiting a Redis
3. **Sprint #18:** Unsubscribe management + email metrics

---

**Implementado por:** GitHub Copilot  
**Revisado por:** Pendiente  
**Status:** ✅ READY FOR TESTING
