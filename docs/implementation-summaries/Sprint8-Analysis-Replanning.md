# Sprint 8 - Análisis y Replanning

**Fecha:** 10 de Diciembre de 2025  
**Estado:** Mitad de Sprint (#8: 7 dic → 13 dic)  
**Contexto:** Sprint 7 completado (QuickCheck MVP + Azure deployment). Atrasados en planning formal de Sprint  8.

---

## 📊 Estado Actual del Proyecto

### Sprint 7 - Completado ✅
- **QuickCheck MVP** implementado end-to-end
- **Azure deployment** funcional:
  - Frontend: Azure Static Web App
  - Backend: Azure Container Apps + ACR
- Demo realizada, reporte académico entregado

### Sprint 8 - Original Plan
| Tarea | Estimación | Descripción |
|-------|------------|-------------|
| 5.1 Scheduler (agenda/node-cron) | 10hs | Job runner tolerante a reinicios |
| 5.2 Generación + persistencia alertas | 7hs | Lógica de creación de alertas |
| 6.2 UI de ejecución (RF-011) | 12hs | UI QuickCheck (¿ya completada?) |
| Overhead (planning, demo, tutorías) | ~8.8hs | Gestión y académico |
| **Total** | **37.8hs** | Buffer: -2.8hs |

**⚠️ Observación Crítica:** La tarea `6.2 UI de ejecución` ya fue completada en Sprint 7 como parte del QuickCheck MVP.

---

## 🎯 Requerimientos Detectados - Análisis Individual

### 1. **QuickCheck: Tracking de Responsable**

**Descripción Original:**
> Identificar quién ejecutó el QuickCheck. Habilitar ingreso de nombre y número de técnico responsable antes de enviar resultados.

**Refinamiento:**
- **Necesidad:** Capturar metadata de responsable al ejecutar QuickCheck
- **Campos propuestos:**
  - `technicianName`: string (requerido)
  - `technicianId`: string (opcional, puede ser DNI, matrícula, etc.)
  - `executedAt`: timestamp (automático)
  - `executorUserId`: ObjectId (referencia a User logueado, automático)

**Capas afectadas:**
```
Domain:          QuickCheckExecution model + TechnicianInfo VO
Contracts:       ExecuteQuickCheckDTO (agregar campos)
Application:     ExecuteQuickCheckUseCase (validar y persistir metadata)
Persistence:     QuickCheckExecutionSchema (nuevos campos)
Presentation:    ExecuteQuickCheckScreen (form modal pre-submit)
```

**Complejidad:** ⭐⭐ (Baja-Media)
- Frontend: Modal simple con 2 inputs + validación
- Backend: Agregar campos a schema + DTO
- No requiere migración de datos (campo nuevo)

**Impacto:** 🎯🎯🎯 (Alto)
- **Auditoría:** Crítico para trazabilidad
- **Responsabilidad:** Identifica quién aprueba/desaprueba
- **Compliance:** Esencial para contextos industriales

**Estimación PERT:** 3-4-6hs = **4.2hs**

**Recomendación:** **✅ INCLUIR** - Es Must Have implícito del RF-011

---

### 2. **Animaciones de Entrada - QuickCheck Items**

**Descripción Original:**
> Agregar animaciones de entrada a los items de quickchecks realizados (reutilizar animaciones de quickcheck items)

**Refinamiento:**
- Animaciones de entrada (fade-in, slide-up) para items en lista de resultados
- Reutilizar animaciones existentes del formulario de ejecución
- Tecnología: Framer Motion o CSS transitions

**Complejidad:** ⭐ (Muy Baja)
- Solo frontend, componente `QuickCheckItemCard`
- Ya existe animación base para reutilizar

**Impacto:** 🎯 (Bajo-Medio)
- **UX:** Mejora percepción de calidad
- **Valor:** No afecta funcionalidad core

**Estimación PERT:** 1-2-3hs = **2hs**

**Recomendación:** **⚠️ NICE TO HAVE** - Solo si sobra tiempo post tareas críticas

---

### 3. **Azure Static Web App: Fix 404 en Refresh**

**Descripción Original:**
> Al refrescar, la página tira 404 debido a que no identifica el routeo

**Refinamiento:**
- **Causa:** Azure SWA no tiene configurado fallback routing para SPA
- **Solución:** Crear `staticwebapp.config.json` con configuración:
```json
{
  "navigationFallback": {
    "rewrite": "/index.html",
    "exclude": ["/assets/*", "/api/*"]
  }
}
```

**Complejidad:** ⭐ (Trivial)
- Solo requiere archivo de configuración
- Sin cambios en código

**Impacto:** 🎯🎯🎯🎯 (Crítico)
- **Bloqueante:** Afecta usabilidad en producción
- **UX:** Usuarios no pueden compartir links directos ni refrescar

**Estimación PERT:** 0.5-1-1.5hs = **1hs**

**Recomendación:** **🚨 CRÍTICO - IMPLEMENTAR INMEDIATAMENTE**

---

### 4. **Reordenar Inputs - Wizard Registro Máquina (Paso 1)**

**Descripción Original:**
> Orden: Marca, Modelo, Type, Nombre de referencia

**Refinamiento:**
- Reorganizar orden de campos en `MachineRegistrationWizard` Step 1
- **Nuevo orden lógico:**
  1. Marca (Brand)
  2. Modelo (Model)
  3. Tipo/Categoría (Type)
  4. Nombre de referencia (Reference Name)

**Complejidad:** ⭐ (Trivial)
- Solo reordenar JSX en componente
- Sin cambios en lógica ni backend

**Impacto:** 🎯🎯 (Medio)
- **UX:** Flujo más natural y coherente
- **Adopción:** Facilita onboarding

**Estimación PERT:** 0.5-0.5-1hs = **0.5hs**

**Recomendación:** **✅ QUICK WIN - INCLUIR**

---

### 5. **Campo "Asignar a" - Registro Máquina**

**Descripción Original:**
> Agregar campo "Asignar a", valor de simple texto por ahora

**Refinamiento:**
- Agregar campo `assignedTo: string` temporal en formulario
- **Consideración futura:** Migrar a `assignedToUserId: ObjectId` cuando haya múltiples usuarios

**Capas afectadas:**
```
Domain:          Machine model (agregar assignedTo?: string)
Contracts:       CreateMachineDTO / UpdateMachineDTO
Persistence:     MachineSchema (nuevo campo opcional)
Presentation:    MachineRegistrationWizard (nuevo input)
```

**Complejidad:** ⭐⭐ (Baja)
- Agregar campo en 4 capas
- Sin validaciones complejas (string libre)

**Impacto:** 🎯🎯🎯 (Alto)
- **Gestión:** Fundamental para asignación de responsabilidades
- **Escalabilidad:** Permite múltiples usuarios en futuro

**Estimación PERT:** 2-3-4hs = **3hs**

**Recomendación:** **✅ INCLUIR** - Valor inmediato para gestión

---

### 6. **Fix Display de Tipo de Máquina**

**Descripción Original:**
> Actualmente muestra el ID ya que es el valor guardado en los datos de máquina

**Refinamiento:**
- **Problema:** Campo `type` guarda enum/ID pero UI muestra valor raw
- **Solución:** Crear mapper/helper:
```typescript
const MACHINE_TYPE_LABELS = {
  EXCAVATOR: 'Excavadora',
  CRANE: 'Grúa',
  FORKLIFT: 'Montacargas',
  // ...
};

function getMachineTypeLabel(type: MachineType): string {
  return MACHINE_TYPE_LABELS[type] || type;
}
```

**Complejidad:** ⭐ (Muy Baja)
- Solo frontend: utility function + actualizar renders

**Impacto:** 🎯🎯 (Medio)
- **UX:** Mejora legibilidad
- **Profesionalismo:** Evita mostrar datos técnicos

**Estimación PERT:** 1-1.5-2hs = **1.5hs**

**Recomendación:** **✅ QUICK WIN - INCLUIR**

---

### 7. **Fix Fuente de Energía - Backend Validation**

**Descripción Original:**
> Actualmente no aceptado en backend. Cubrir todas las capas (presentación, aplicación, persistencia)

**Refinamiento:**
- **Problema:** Campo `powerSource` no validado/persistido correctamente
- **Scope:** 
  - Verificar schema Mongoose tiene campo `powerSource`
  - Validar DTO Zod incluye campo
  - Asegurar mapping correcto en repositorio

**Capas afectadas:**
```
Domain:          Machine model (verificar powerSource existe)
Contracts:       CreateMachineDTO (agregar/validar powerSource)
Persistence:     MachineSchema (verificar campo)
Application:     Validación en Use Case
```

**Complejidad:** ⭐⭐ (Baja-Media)
- Depende de si campo existe parcialmente o falta completamente
- Puede requerir investigación de bug actual

**Impacto:** 🎯🎯🎯 (Alto)
- **Funcionalidad:** Dato esencial del equipo
- **Integridad:** Evita pérdida de información

**Estimación PERT:** 2-3-5hs = **3.2hs**

**Recomendación:** **✅ INCLUIR** - Es parte del RF-005 (Registro máquina)

---

### 8. **Tasa de Uso - Horas Diarias y Días Semanales**

**Descripción Original:**
> Mini-sección en paso 2 de registro con campos `horasDiarias` y `diasSemanales`. Requiere refinamiento en todas las capas.

**Refinamiento:**
- **Nuevo objeto/VO:** `UsageRate`
  - `dailyHours`: number (1-24)
  - `weeklyDays`: number (1-7)
  - Cálculo derivado: `weeklyHours = dailyHours * weeklyDays`
- **Uso:** Cálculo de alertas basado en horas reales de uso (no calendario)

**Capas afectadas:**
```
Domain:          UsageRate VO + Machine.usageRate
Contracts:       UsageRateDTO (validación 1-24, 1-7)
Persistence:     Embedded subdocument en MachineSchema
Application:     Lógica de cálculo en Alert scheduling
Presentation:    Nuevo componente UsageRateInput en Wizard Step 2
```

**Complejidad:** ⭐⭐⭐ (Media-Alta)
- **Estructural:** Nuevo concepto en modelo de dominio
- **Validación:** Rangos numéricos + lógica de negocio
- **Integración:** Afecta cálculo de alertas (tarea 5.1/5.2)

**Impacto:** 🎯🎯🎯🎯 (Muy Alto)
- **Precisión:** Alertas basadas en uso real vs tiempo calendario
- **Diferenciador:** Feature clave del producto
- **Dependencia:** Crítico para RF-010 (Alertas)

**Estimación PERT:** 6-8-12hs = **8.3hs**

**Recomendación:** **✅ CRÍTICO - INCLUIR** - Fundamental para lógica de alertas

---

### 9. **Sistema de Fotos (Cloudinary)**

**Descripción Original:**
> Sistema para máquinas y usuarios, guardado en Cloudinary. Readaptar código de proyecto React Native.

**Refinamiento:**
- **Scope:**
  - Upload de fotos (máquinas: múltiples, usuarios: avatar único)
  - Integración Cloudinary SDK
  - Preview, crop, resize en frontend
  - URL persistence en backend

**Capas afectadas:**
```
Infrastructure:  Cloudinary service wrapper
Domain:          Machine.photos[], User.avatarUrl
Contracts:       UploadPhotoDTO, PhotoMetadata
Application:     UploadPhotoUseCase, DeletePhotoUseCase
Persistence:     URLs en schemas
Presentation:    PhotoUploader component, ImagePicker, Cropper
```

**Complejidad:** ⭐⭐⭐⭐ (Alta)
- **Integración externa:** Cloudinary setup + API keys
- **File handling:** Multipart uploads, validaciones
- **UX:** Crop, preview, gestión de múltiples imágenes
- **Security:** Signed uploads, transformaciones

**Impacto:** 🎯🎯🎯 (Alto)
- **Valor:** Identificación visual de equipos
- **Profesionalismo:** Feature esperada en apps modernas
- **Diferenciador:** No es común en competencia

**Estimación PERT:** 12-16-24hs = **17hs**

**Recomendación:** **⚠️ POSTPONER** - Demasiado tiempo para Sprint 8. Mover a Sprint 9-10.

---

### 10. **Navigation Drawer**

**Descripción Original:**
> Drawer de navegación disponible desde cualquier página con acceso a páginas principales.

**Refinamiento:**
- **Componente:** Drawer/Sidebar con navegación global
- **Tecnología:** React Aria o similar
- **Funcionalidad:**
  - Estado persistente (abierto/cerrado)
  - Responsive (desktop: sidebar, mobile: drawer)
  - Links a: Dashboard, Máquinas, Mantenimientos, QuickCheck, Notificaciones

**Capas afectadas:**
```
Presentation:    NavigationDrawer component
                 Layout wrapper para todas las rutas
                 Navigation state management (Zustand)
```

**Complejidad:** ⭐⭐⭐ (Media)
- **UI:** Componente complejo con animaciones
- **Integración:** Requiere refactor de layout actual
- **Responsive:** Lógica para desktop/mobile

**Impacto:** 🎯🎯🎯 (Alto)
- **UX:** Navegación más fluida
- **Productividad:** Acceso rápido a secciones
- **Escalabilidad:** Facilita agregar nuevas secciones

**Estimación PERT:** 8-10-14hs = **10.3hs**

**Recomendación:** **⚠️ DEFER** - Valioso pero no crítico. Mover a Sprint 9-10.

---

### 11. **Reevaluación de CronJobs vs Lógica de Alertas**

**Descripción Original:**
> Evaluar si cronjobs siguen siendo útiles. Contexto: alertas deben dispararse después de X horas de uso real (considerando días de no uso, sumatoria de `hoursOfDailyUse`).

**Refinamiento:**
- **Problema actual:** Cronjobs trabajan con tiempo calendario, no uso real
- **Alternativa propuesta:**
  - **Event-driven alerts:** Calcular en cada `MachineUsageLogEvent` si alerta debe dispararse
  - **Híbrido:** Cronjob diario que revisa acumulado de horas vs threshold
- **Consideraciones:**
  - Máquinas pueden tener `usageRate.dailyHours` variables
  - Necesidad de tracking de horas de uso real

**Arquitectura propuesta:**
```typescript
// Enfoque híbrido recomendado
CronJob (1x día) → CheckPendingAlertsUseCase
  ↓
  Para cada máquina con reminders activos:
    - Calcular horas acumuladas desde último mantenimiento
    - Comparar con threshold del reminder
    - Si threshold alcanzado: generar alerta
```

**Complejidad:** ⭐⭐⭐⭐ (Alta)
- **Lógica de negocio:** Cálculo complejo de horas acumuladas
- **Architectural decision:** Impacta diseño de sistema de alertas
- **Testing:** Casos edge (pausas, weekends, variabilidad de uso)

**Impacto:** 🎯🎯🎯🎯 (Crítico)
- **Precisión:** Core value del RF-010
- **Diferenciador:** Alertas basadas en uso real vs competitors
- **Foundational:** Afecta tareas 5.1 y 5.2

**Estimación PERT:** 6-8-12hs = **8.3hs** (análisis + prototipo de lógica)

**Recomendación:** **✅ CRÍTICO - REQUIERE ANÁLISIS ARQUITECTÓNICO** - Debe resolverse antes de implementar scheduler

---

## 📈 Matriz de Priorización (Impact vs Complexity)

```
   Alto Impacto
        ↑
  [3]   │   [8][11]    [1]
        │   
        │         [5][7]
  [9]   │   [10]
        │         [4][6]
  [2]   │   
        │
──────────────────────────→ Alta Complejidad
  Baja Complejidad
```

**Leyenda:**
- [1] QuickCheck user tracking
- [2] Animaciones entrada
- [3] Fix Azure routing 404
- [4] Reordenar inputs máquina
- [5] Campo "Asignar a"
- [6] Fix display tipo máquina
- [7] Fix fuente energía backend
- [8] Tasa de Uso
- [9] Sistema de fotos
- [10] Navigation Drawer
- [11] Reevaluación cronjobs

---

## 🎯 Propuesta Sprint 8 Refinado

### **Quick Wins (Implementar AHORA - miércoles 10 dic)**
Total: **3.5hs**

| ID | Tarea | Estimación | Justificación |
|----|-------|------------|---------------|
| [3] | Fix Azure routing 404 | 1hs | 🚨 Bloqueante en producción |
| [4] | Reordenar inputs wizard | 0.5hs | Trivial, mejora UX |
| [6] | Fix display tipo máquina | 1.5hs | Bug visual, rápido de resolver |
| [2] | Animaciones entrada *(opcional)* | 2hs | Solo si sobra tiempo |

---

### **Critical Path (Sprint 8 Core - jue 11 a sáb 13 dic)**
Total: **27.2hs**

#### **Bloque 1: Refinamientos QuickCheck & Máquina** (10.7hs)
| ID | Tarea | Estimación | Dependencias |
|----|-------|------------|--------------|
| [1] | QuickCheck user tracking | 4.2hs | - |
| [5] | Campo "Asignar a" | 3hs | - |
| [7] | Fix fuente energía backend | 3.2hs | - |

#### **Bloque 2: Tasa de Uso (foundation para alertas)** (8.3hs)
| ID | Tarea | Estimación | Nota |
| ----|-------|------------|------|
| [8] | Tasa de Uso (dailyHours + weeklyDays) | 8.3hs | Crítico para lógica alertas |

#### **Bloque 3: Decisión Arquitectónica + Alertas** (8.2hs + análisis)
| ID | Tarea | Estimación | Tipo |
|----|-------|------------|------|
| [11] | Reevaluación cronjobs (análisis + prototipo lógica) | 8.3hs | Arquitectónico |
| 5.1 | Scheduler (simplificado basado en decisión [11]) | TBD | Depende de [11] |

**⚠️ Nota:** Tareas 5.1 y 5.2 del plan original deben esperar resolución de [11]

---

### **Deferred to Sprint 9-10**

| ID | Tarea | Estimación | Razón |
|----|-------|------------|-------|
| [9] | Sistema de fotos Cloudinary | 17hs | Demasiado tiempo, no crítico para MVP core |
| [10] | Navigation Drawer | 10.3hs | Valioso pero no crítico, mejor post-estabilización |
| 5.2 | Generación + persistencia alertas | 7hs | Depende de resolución arquitectónica [11] |

---

## 📊 Comparativa: Original vs Refinado

| Concepto | Plan Original Sprint 8 | Plan Refinado Sprint 8 |
|----------|------------------------|------------------------|
| **Desarrollo core** | 29hs | 30.7hs |
| **Overhead** | 8.8hs | 8.8hs |
| **Total** | 37.8hs | 39.5hs |
| **Buffer** | -2.8hs | -4.5hs |
| **Enfoque** | Scheduler + Alertas | QuickCheck refinements + Usage Rate foundation + Architectural decision |
| **Riesgo técnico** | Medio (scheduler sin claridad de lógica) | Bajo (resolver arquitectura primero) |

**Justificación del cambio:**
1. Tarea `6.2 UI ejecución` ya completada en Sprint 7 → Libera 12hs
2. Lógica de alertas requiere foundation (Usage Rate) → Priorizar [8]
3. Decisión arquitectónica ([11]) debe preceder implementación scheduler → Análisis primero
4. Quick wins detectados ([3][4][6]) son bloqueantes/triviales → Implementar ya

---

## 🚦 Recomendaciones Estratégicas

### **1. Estrategia de Ejecución (próximos 3 días)**

**Miércoles 10 Dic (HOY):**
- [3] Fix Azure routing (1hs) - 🚨 **URGENTE**
- [4] Reordenar inputs (0.5hs)
- [6] Fix display tipo máquina (1.5hs)
- **Total día:** 3hs

**Jueves 11 Dic:**
- [1] QuickCheck user tracking (4.2hs)
- [5] Campo "Asignar a" (3hs)
- **Total día:** 7.2hs

**Viernes 12 Dic:**
- [7] Fix fuente energía (3.2hs)
- [8] Tasa de Uso - Part 1 (4hs)
- **Total día:** 7.2hs

**Sábado 13 Dic:**
- [8] Tasa de Uso - Part 2 (4.3hs)
- [11] Análisis cronjobs (4hs inicial)
- Demo + Planning Sprint 9 (2.8hs)
- **Total día:** 11.1hs

---

### **2. Decisión Crítica: Scheduler Implementation**

**Pregunta clave:** ¿Implementar scheduler en Sprint 8 o diferir a Sprint 9?

**Opción A - Implementar en Sprint 8 (NO RECOMENDADO):**
- ✅ Cumple plan original
- ❌ Riesgo: implementar sin claridad de lógica de uso real
- ❌ Posible refactor completo en futuro

**Opción B - Diferir a Sprint 9 (RECOMENDADO):**
- ✅ Tiempo para análisis arquitectónico correcto
- ✅ Implementación con lógica de Usage Rate ya integrada
- ✅ Evita refactors costosos
- ⚠️ Retrasa RF-010 (Alertas) una semana

**Recomendación:** **Opción B** - "Make it right, not fast"

---

### **3. Gestión de Expectativas**

**Comunicar a stakeholders:**
- Sprint 8 pivotea hacia **"foundation for alerts"** en vez de implementación directa
- Se priorizan **refinamientos críticos post-QuickCheck**
- Decisión arquitectónica de alertas es **inversión que previene deuda técnica**
- Alertas completas en **Sprint 9** con implementación correcta

---

## ✅ Checklist Final Sprint 8

### Must Complete:
- [ ] [3] Fix Azure routing 404
- [ ] [4] Reorder machine registration inputs
- [ ] [6] Fix machine type display
- [ ] [1] QuickCheck user tracking
- [ ] [5] Machine "Assigned To" field
- [ ] [7] Fix power source backend validation
- [ ] [8] Usage Rate implementation (dailyHours + weeklyDays)
- [ ] [11] Cronjob evaluation + architectural decision document

### Nice to Have:
- [ ] [2] Entrance animations for QuickCheck items
- [ ] Partial scheduler prototype (if time permits post architectural decision)

### Deferred:
- [ ] [9] Cloudinary photo system → Sprint 10
- [ ] [10] Navigation Drawer → Sprint 9
- [ ] 5.1 Full Scheduler → Sprint 9
- [ ] 5.2 Alert generation → Sprint 9

---

**Próximo paso:** Revisar este documento, iterar sobre prioridades y confirmar plan final para ejecutar.
