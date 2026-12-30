# 🔧 Sistema de Eventos de Máquina (Machine Events History)

## **Objetivo**

Implementar un **sistema de historial de eventos** para máquinas que registre tanto eventos automáticos (generados por el sistema) como eventos manuales (reportados por usuarios). Funcionará de manera similar al sistema de notificaciones pero enfocado en trazabilidad y auditoría de máquinas.

---

## **Arquitectura - Doble Entidad (MachineEvent + MachineEventType)**

### **Patrón de Crowdsourcing de Tipos**

Siguiendo el patrón exitoso de **MachineType**, implementamos eventos con **dos entidades**:

1. **MachineEvent** (subdocumento en Machine): Instancia específica del evento
2. **MachineEventType** (colección independiente): Catálogo de tipos creados dinámicamente por usuarios

```typescript
// Colección independiente - Catálogo global
interface MachineEventType {
  _id: string;
  name: string;                    // "Mantenimiento", "Incidente", "Limpieza", etc.
  normalizedName: string;          // Para búsquedas case-insensitive
  systemGenerated: boolean;        // true para tipos del sistema (ej: "QuickCheck Desaprobado")
  createdBy: string | null;        // userId del creador (null si es sistema)
  timesUsed: number;               // Para ordenar por popularidad
  isActive: boolean;               // Soft delete
  createdAt: Date;
}

// Subdocumento en Machine - Instancia del evento
interface Machine {
  _id: string;
  name: string;
  ownerId: string;
  // ... otros campos
  eventsHistory: MachineEvent[];  // ✅ Subdocumento array
}

interface MachineEvent {
  _id: string;
  typeId: string;                  // ✅ Referencia a MachineEventType._id
  title: string;                   // Título descriptivo del evento específico
  description: string;             // Descripción detallada
  createdBy: string;               // userId del creador
  isSystemGenerated: boolean;      // true si lo creó el sistema automáticamente
  createdAt: Date;
  metadata?: Record<string, any>;  // Datos adicionales específicos (JSON flexible)
}
```

**Ventajas del patrón:**
- ✅ **Flexibilidad total:** Usuarios crean sus propios tipos sin límites
- ✅ **Escalabilidad:** No requiere redeploy para agregar nuevos tipos
- ✅ **UX personalizada:** Empresa A dice "Ruptura", Empresa B dice "Incidente" → ambos válidos
- ✅ **Popularidad orgánica:** Tipos más usados (`timesUsed`) aparecen primero en autocomplete
- ✅ **Normalización automática:** "mantenimiento" y "Mantenimiento" son el mismo tipo
- ✅ **1:N con N pequeño:** 100-300 eventos/máquina es razonable para MVP
- ✅ **Queries simples:** `Machine.findById()` trae toda la historia
- ✅ **Consistencia transaccional:** Eventos siempre asociados a máquina válida

---

## **¿Por qué NO usar enums hardcodeados?**

### **Problemas con enums:**
```typescript
// ❌ MAL: Enums rígidos requieren código para cada nuevo tipo
enum MachineEventType {
  MAINTENANCE = 'MAINTENANCE',
  INCIDENT = 'INCIDENT',
  REPAIR = 'REPAIR'
  // ¿Qué pasa si usuario quiere "Limpieza profunda"? → Requiere redeploy
}
```

### **Solución con MachineEventType dinámico:**
```typescript
// ✅ BIEN: Usuario crea tipo on-the-fly
// Usuario escribe "Limpieza profunda" en autocomplete
// → Si no existe, CreateEventTypeUseCase lo crea automáticamente
// → Todos los usuarios ahora tienen ese tipo disponible
// → Crowdsourcing orgánico del catálogo
```

---

## **¿Por qué NO usar category ni severity?**

### **1. Category es redundante:**
- El propio `typeId` ya define la categoría
- Ejemplo: Tipo "Mantenimiento Preventivo" vs "Mantenimiento Correctivo" son tipos diferentes
- Agregar campo `category` crearía ambigüedad y duplicación

### **2. Severity es ambiguo:**
- ¿Qué severidad tiene un "Mantenimiento completado"? (ninguna)
- ¿Qué severidad tiene un "QuickCheck aprobado"? (ninguna)
- ¿Qué severidad tiene una "Limpieza"? (ninguna)
- Solo incidentes/fallas tendrían severidad, pero eso se puede expresar en el **tipo mismo**:
  - "Falla Crítica" (tipo)
  - "Falla Menor" (tipo)
  - "Incidente Grave" (tipo)

### **3. Metadata cubre casos especiales:**
```typescript
// Si necesitas datos adicionales específicos, usa metadata:
{
  typeId: "quickcheck-fail",
  title: "QuickCheck Desaprobado",
  metadata: {
    score: 45,           // ← Aquí puedes inferir "severidad" si lo necesitas
    failedItems: [...],
    totalItems: 20
  }
}
```

---

## **Tareas del Sistema (4 fases)**

### **📦 Tarea 4.2a: Domain + Contracts + Persistence (5hs)**

**Propósito:** Integración de entidades existentes con Machine y contratos API

**IMPORTANTE:** Las entidades `MachineEvent` y `MachineEventType` **YA EXISTEN** en el codebase:
- `packages/domain/src/entities/machine-event/machine-event.entity.ts`
- `packages/domain/src/entities/machine-event-type/machine-event-type.entity.ts`

**Lo que falta implementar:**

**Domain Layer:**
- ✅ `MachineEvent` entity ya existe con campos correctos
- ✅ `MachineEventType` entity ya existe con patrón crowdsourcing
- ⚠️ **Verificar** si `IMachine` interface tiene `eventsHistory?: readonly IMachineEvent[]`
- ⚠️ **Agregar** métodos a `IMachineRepository`:
  - `addEvent(machineId: MachineId, event: IMachineEvent): Promise<Result<void, DomainError>>`
  - `getMachineEvents(machineId: MachineId, filters: EventFilters): Promise<Result<PaginatedEvents, DomainError>>`
  - `getEventsCount(machineId: MachineId): Promise<Result<number, DomainError>>`

**Contracts Layer:**
- ⚠️ **Crear/verificar** `machine-event.contract.ts` con schemas Zod:
  ```typescript
  // MachineEventSchema (validación completa)
  export const MachineEventSchema = z.object({
    id: z.string(),
    machineId: z.string(),
    typeId: z.string(),           // ✅ Referencia a MachineEventType
    title: z.string().min(3).max(100),
    description: z.string().min(10).max(500),
    createdBy: z.string(),
    isSystemGenerated: z.boolean(),
    createdAt: z.coerce.date(),
    metadata: z.record(z.any()).optional()
  });
  
  // CreateMachineEventRequestSchema (para reportar manual)
  export const CreateMachineEventRequestSchema = z.object({
    typeId: z.string().optional(),         // Si existe el tipo
    typeName: z.string().optional(),       // Si crea nuevo tipo
    title: z.string().min(3).max(100),
    description: z.string().min(10).max(500),
    metadata: z.record(z.any()).optional()
  }).refine(data => data.typeId || data.typeName, {
    message: 'Debe proporcionar typeId o typeName'
  });
  
  // GetMachineEventsQuerySchema (filtros)
  export const GetMachineEventsQuerySchema = z.object({
    typeId: z.string().optional(),
    dateFrom: z.coerce.date().optional(),
    dateTo: z.coerce.date().optional(),
    search: z.string().optional(),        // Buscar en title/description
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20)
  });
  
  // EventTypeSchema (para CRUD de tipos)
  export const EventTypeSchema = z.object({
    id: z.string(),
    name: z.string(),
    normalizedName: z.string(),
    systemGenerated: z.boolean(),
    timesUsed: z.number(),
    isActive: z.boolean()
  });
  ```

**Persistence Layer:**
- ⚠️ **Crear** `MachineEventSubSchema` en `machine.model.ts`:
  ```typescript
  const MachineEventSubSchema = new Schema({
    typeId: { type: String, required: true, index: true },
    title: { type: String, required: true, maxlength: 100 },
    description: { type: String, required: true, maxlength: 500 },
    createdBy: { type: String, required: true },
    isSystemGenerated: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now },
    metadata: { type: Schema.Types.Mixed, default: null }
  }, { _id: true });  // Auto-generate _id for subdocuments
  
  // Agregar a MachineSchema
  const MachineSchema = new Schema({
    // ... campos existentes
    eventsHistory: [MachineEventSubSchema]
  });
  
  // Índices compuestos
  MachineSchema.index({ 'eventsHistory.createdAt': -1 });
  MachineSchema.index({ 'eventsHistory.typeId': 1, 'eventsHistory.createdAt': -1 });
  ```

- ⚠️ **Verificar** `MachineEventTypeSchema` como colección separada (similar a MachineTypeSchema)
- ⚠️ **Implementar** métodos en `MachineRepository`:
  ```typescript
  async addEvent(machineId: MachineId, event: IMachineEvent): Promise<Result<void, DomainError>> {
    // MongoDB: $push a eventsHistory array
    // Incrementar MachineEventType.timesUsed
  }
  
  async getMachineEvents(machineId: MachineId, filters: EventFilters): Promise<Result<PaginatedEvents, DomainError>> {
    // Obtener máquina, filtrar eventsHistory in-memory
    // Sort por createdAt desc, paginar
  }
  ```

**Resultado:** Infraestructura completa para persistir eventos con tipos dinámicos.

---

### **⚙️ Tarea 4.2b: Application Layer Backend (7hs)**

**Propósito:** Lógica de negocio, API REST y CRUD de tipos

**Use Cases (5 modulares):**

**1. CreateMachineEventUseCase:**
```typescript
async execute(request: {
  machineId: string;
  event: {
    typeId?: string;        // Si usa tipo existente
    typeName?: string;      // Si crea nuevo tipo
    title: string;
    description: string;
    metadata?: Record<string, any>;
  };
  requestingUserId: string;
}): Promise<Result<void, DomainError>> {
  // 1. Validar ownership o shared access
  const machine = await machineRepository.findById(machineId);
  if (!machine.success) return err(machine.error);
  
  const isOwner = machine.data.ownerId === requestingUserId;
  const hasAccess = await checkSharedAccess(machineId, requestingUserId, 'viewEvents');
  if (!isOwner && !hasAccess) {
    return err(DomainError.forbidden('No permissions'));
  }
  
  // 2. Obtener o crear tipo de evento
  let eventTypeId = request.event.typeId;
  if (!eventTypeId && request.event.typeName) {
    // Crear nuevo tipo
    const createTypeResult = await createEventTypeUseCase.execute({
      name: request.event.typeName,
      createdBy: requestingUserId
    });
    if (!createTypeResult.success) return err(createTypeResult.error);
    eventTypeId = createTypeResult.data.id;
  }
  
  // 3. Crear MachineEvent
  const machineEvent = MachineEvent.createUserEvent({
    machineId: machineId,
    createdBy: requestingUserId,
    typeId: eventTypeId,
    title: request.event.title,
    description: request.event.description,
    metadata: request.event.metadata
  });
  
  // 4. Persistir evento
  const result = await machineRepository.addEvent(machineId, machineEvent.toPublicInterface());
  if (!result.success) return err(result.error);
  
  // 5. NO crear notificación para eventos manuales (evitar spam)
  // Solo eventos críticos del sistema crean notificaciones (ver 6.6)
  
  return ok(undefined);
}
```

**2. CreateEventTypeUseCase:**
```typescript
async execute(request: {
  name: string;
  createdBy: string;
}): Promise<Result<MachineEventType, DomainError>> {
  // 1. Normalizar nombre
  const normalized = request.name.trim().toLowerCase();
  
  // 2. Buscar si ya existe (evitar duplicados)
  const existing = await eventTypeRepository.findByNormalizedName(normalized);
  if (existing.success && existing.data) {
    // Ya existe, incrementar timesUsed
    await eventTypeRepository.incrementUsage(existing.data.id);
    return ok(existing.data);
  }
  
  // 3. Crear nuevo tipo
  const eventType = MachineEventType.create({
    name: request.name.trim(),
    createdBy: request.createdBy
  });
  
  const result = await eventTypeRepository.save(eventType);
  return result;
}
```

**3. SearchEventTypesUseCase (para autocomplete):**
```typescript
async execute(query: string): Promise<Result<MachineEventType[], DomainError>> {
  // Búsqueda fuzzy por normalizedName
  // Ordenar por timesUsed desc (los más populares primero)
  const types = await eventTypeRepository.search(query, limit: 10);
  return ok(types);
}
```

**4. GetMachineEventsUseCase** (ya descrito arriba)

**5. GetPopularEventTypesUseCase:**
```typescript
async execute(limit: number = 10): Promise<Result<MachineEventType[], DomainError>> {
  // Obtener tipos más usados para sugerencias
  const types = await eventTypeRepository.findMostUsed(limit);
  return ok(types);
}
```

**Controllers:**

**A. MachineEventController:**
```typescript
// POST /api/machines/:machineId/events
async createEvent(req: Request, res: Response) {
  const parsed = CreateMachineEventRequestSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error });
  
  const result = await createMachineEventUseCase.execute({
    machineId: req.params.machineId,
    event: parsed.data,
    requestingUserId: req.user.id
  });
  
  if (!result.success) {
    return res.status(500).json({ error: result.error.message });
  }
  
  return res.status(201).json({ success: true });
}

// GET /api/machines/:machineId/events
async getEvents(req: Request, res: Response) {
  const parsed = GetMachineEventsQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: parsed.error });
  
  const result = await getMachineEventsUseCase.execute({
    machineId: req.params.machineId,
    filters: parsed.data,
    requestingUserId: req.user.id
  });
  
  if (!result.success) {
    return res.status(500).json({ error: result.error.message });
  }
  
  return res.status(200).json({ success: true, data: result.data });
}
```

**B. EventTypeController:**
```typescript
// GET /api/event-types/search?q=mantenimiento
async searchTypes(req: Request, res: Response) {
  const query = req.query.q as string;
  const result = await searchEventTypesUseCase.execute(query);
  return res.status(200).json({ success: true, data: result.data });
}

// GET /api/event-types/popular?limit=10
async getPopular(req: Request, res: Response) {
  const limit = Number(req.query.limit) || 10;
  const result = await getPopularEventTypesUseCase.execute(limit);
  return res.status(200).json({ success: true, data: result.data });
}
```

**Resultado:** API REST funcional + CRUD de tipos dinámicos.

---

### **🎨 Tarea 4.2c: Frontend UI Components (6hs)**

**Propósito:** Componentes visuales de la interfaz

**Componentes:**

**1. EventHistoryScreen** (`/machines/:id/events`):
```tsx
export function EventHistoryScreen() {
  const { machineId } = useParams();
  const [filters, setFilters] = useState({ typeId: '', search: '', dateRange: null });
  
  return (
    <div className="container">
      <Breadcrumbs>
        <Link to="/machines">Máquinas</Link>
        <Link to={`/machines/${machineId}`}>{machine.name}</Link>
        <span>Historial de Eventos</span>
      </Breadcrumbs>
      
      <header>
        <h1>Historial de Eventos</h1>
        <Button onClick={() => setShowReportModal(true)}>
          Reportar Evento
        </Button>
      </header>
      
      <EventFilters 
        filters={filters}
        onFiltersChange={setFilters}
        eventTypes={eventTypes}  // Cargados dinámicamente
      />
      
      <EventList 
        events={filteredEvents}  // Mockear por ahora
        onEventClick={handleEventClick}
      />
      
      {showDetailModal && (
        <EventDetailModal event={selectedEvent} onClose={...} />
      )}
      
      {showReportModal && (
        <ReportEventModal machineId={machineId} onClose={...} />
      )}
    </div>
  );
}
```

**2. EventFilters:**
```tsx
export function EventFilters({ filters, onFiltersChange, eventTypes }) {
  return (
    <div className="filters">
      <Select
        label="Tipo de Evento"
        options={eventTypes}  // [{id, name}]
        value={filters.typeId}
        onChange={(val) => onFiltersChange({ ...filters, typeId: val })}
      />
      
      <DateRangePicker
        value={filters.dateRange}
        onChange={(range) => onFiltersChange({ ...filters, dateRange: range })}
      />
      
      <SearchInput
        placeholder="Buscar en título o descripción..."
        value={filters.search}
        onChange={(val) => onFiltersChange({ ...filters, search: val })}
      />
    </div>
  );
}
```

**3. EventList + EventItem:**
```tsx
export function EventList({ events, onEventClick }) {
  if (events.length === 0) {
    return <EmptyState message="No hay eventos registrados. Reporta el primero." />;
  }
  
  return (
    <div className="event-list">
      {events.map(event => (
        <EventItem key={event.id} event={event} onClick={() => onEventClick(event)} />
      ))}
    </div>
  );
}

export function EventItem({ event, onClick }) {
  return (
    <div className="event-item" onClick={onClick}>
      <div className="icon">
        {event.isSystemGenerated ? <Bot /> : <User />}
      </div>
      <div className="content">
        <h3>{event.title}</h3>
        <div className="meta">
          <Badge>{event.typeName}</Badge>
          <span className="date">{formatRelative(event.createdAt)}</span>
          {event.isSystemGenerated && <Badge variant="system">Automático</Badge>}
        </div>
      </div>
    </div>
  );
}
```

**4. EventDetailModal:**
```tsx
export function EventDetailModal({ event, onClose }) {
  return (
    <Modal onClose={onClose}>
      <h2>{event.title}</h2>
      
      <div className="details">
        <InfoRow label="Tipo" value={event.typeName} />
        <InfoRow label="Reportado por" value={event.createdBy} />
        <InfoRow label="Fecha" value={formatDate(event.createdAt)} />
        <InfoRow 
          label="Origen" 
          value={event.isSystemGenerated ? 'Sistema' : 'Manual'} 
        />
        
        <div className="description">
          <h4>Descripción</h4>
          <p>{event.description}</p>
        </div>
        
        {event.metadata && (
          <div className="metadata">
            <h4>Información Adicional</h4>
            <pre>{JSON.stringify(event.metadata, null, 2)}</pre>
          </div>
        )}
      </div>
      
      <div className="actions">
        {/* Placeholders - no funcionales */}
        <Button variant="secondary">Contactar Proveedor</Button>
        <Button variant="secondary">Crear Tarea de Seguimiento</Button>
      </div>
    </Modal>
  );
}
```

**5. ReportEventModal (clave para crowdsourcing):**
```tsx
export function ReportEventModal({ machineId, onClose }) {
  const { register, handleSubmit, formState: { errors } } = useForm();
  
  return (
    <Modal onClose={onClose}>
      <h2>Reportar Evento</h2>
      
      <form onSubmit={handleSubmit(onSubmit)}>
        {/* Autocomplete con creación on-the-fly */}
        <EventTypeAutocomplete
          {...register('eventType')}
          label="Tipo de Evento"
          placeholder="Escribe o selecciona tipo..."
          hint="Si el tipo no existe, se creará automáticamente"
          // Permite typeName (nuevo) o typeId (existente)
        />
        
        <Input
          {...register('title', { required: true, minLength: 3, maxLength: 100 })}
          label="Título"
          placeholder="Ej: Mantenimiento preventivo realizado"
        />
        
        <Textarea
          {...register('description', { required: true, minLength: 10, maxLength: 500 })}
          label="Descripción"
          placeholder="Describe el evento en detalle..."
          rows={6}
        />
        
        <Textarea
          {...register('metadata')}
          label="Información Adicional (JSON, opcional)"
          placeholder='{"costo": 1500, "proveedor": "Acme Corp"}'
        />
        
        <div className="actions">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit">
            Reportar Evento
          </Button>
        </div>
      </form>
    </Modal>
  );
}
```

**6. EventTypeAutocomplete (componente clave):**
```tsx
export function EventTypeAutocomplete({ value, onChange, ...props }) {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  
  // Mock: en tarea 4.2d se conectará a API
  const handleSearch = debounce(async (q) => {
    // GET /api/event-types/search?q=mantenimiento
    const results = mockSearch(q);
    setSuggestions(results);
  }, 300);
  
  return (
    <Combobox
      {...props}
      query={query}
      onQueryChange={(q) => {
        setQuery(q);
        handleSearch(q);
      }}
      options={suggestions}
      onSelect={(option) => {
        // option puede ser existente (typeId) o nuevo (typeName)
        onChange(option);
      }}
      allowCreate={true}  // ← Permite crear nuevos tipos
      createLabel={(q) => `Crear tipo "${q}"`}
    />
  );
}
```

**Resultado:** UI completa sin conexión a API (props mockeadas).

---

### **🔌 Tarea 4.2d: Frontend Integration (6hs)**

**Propósito:** Conectar UI con API y gestión de estado

**Service - machineEventService.ts:**
```typescript
export const machineEventService = {
  async getMachineEvents(
    machineId: string,
    filters: GetMachineEventsQuery
  ): Promise<GetMachineEventsResponse> {
    const params = new URLSearchParams({
      typeId: filters.typeId || '',
      dateFrom: filters.dateFrom?.toISOString() || '',
      dateTo: filters.dateTo?.toISOString() || '',
      search: filters.search || '',
      page: filters.page.toString(),
      limit: filters.limit.toString()
    });
    
    const response = await api.get(
      `/api/machines/${machineId}/events?${params}`
    );
    return response.data;
  },

  async createMachineEvent(
    machineId: string,
    event: CreateMachineEventRequest
  ): Promise<void> {
    await api.post(`/api/machines/${machineId}/events`, event);
  },
  
  // Servicios para EventTypes
  async searchEventTypes(query: string): Promise<MachineEventType[]> {
    const response = await api.get(`/api/event-types/search?q=${query}`);
    return response.data.data;
  },
  
  async getPopularEventTypes(limit: number = 10): Promise<MachineEventType[]> {
    const response = await api.get(`/api/event-types/popular?limit=${limit}`);
    return response.data.data;
  }
};
```

**TanStack Query Hooks:**

```typescript
// Hook para eventos de máquina
export function useMachineEvents(
  machineId: string,
  filters: MachineEventFilters
) {
  return useQuery({
    queryKey: ['machine-events', machineId, filters],
    queryFn: () => machineEventService.getMachineEvents(machineId, filters),
    refetchInterval: 60000, // Polling cada 60s (menos frecuente que notificaciones)
    refetchOnWindowFocus: true,
    enabled: !!machineId
  });
}

// Hook para crear evento
export function useCreateMachineEvent(machineId: string) {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (event: CreateMachineEventRequest) =>
      machineEventService.createMachineEvent(machineId, event),
    onSuccess: () => {
      // Invalidar cache de eventos
      queryClient.invalidateQueries(['machine-events', machineId]);
      // Toast success
      toast.success('Evento reportado exitosamente');
    },
    onError: (error) => {
      toast.error('Error al reportar evento: ' + error.message);
    }
  });
}

// Hook para buscar tipos de eventos (autocomplete)
export function useSearchEventTypes(query: string) {
  return useQuery({
    queryKey: ['event-types', 'search', query],
    queryFn: () => machineEventService.searchEventTypes(query),
    enabled: query.length >= 2, // Solo buscar si hay 2+ caracteres
    staleTime: 5 * 60 * 1000 // Cache 5 minutos
  });
}

// Hook para tipos populares (sugerencias iniciales)
export function usePopularEventTypes() {
  return useQuery({
    queryKey: ['event-types', 'popular'],
    queryFn: () => machineEventService.getPopularEventTypes(),
    staleTime: 10 * 60 * 1000 // Cache 10 minutos
  });
}
```

**Integration:**

```tsx
// EventHistoryScreen integrado
export function EventHistoryScreen() {
  const { machineId } = useParams();
  const [filters, setFilters] = useState({
    typeId: '',
    search: '',
    dateRange: null,
    page: 1,
    limit: 20
  });
  
  // ✅ Conectar con API
  const { data, isLoading, error } = useMachineEvents(machineId, filters);
  
  // Estados
  if (isLoading) return <LoadingSkeleton />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (!data || data.events.length === 0) {
    return <EmptyState message="No hay eventos. Reporta el primero." />;
  }
  
  return (
    <div>
      {/* ... componentes UI con data real */}
      <EventList events={data.events} onEventClick={...} />
      <Pagination 
        currentPage={filters.page}
        totalPages={data.totalPages}
        onPageChange={(page) => setFilters({ ...filters, page })}
      />
    </div>
  );
}

// ReportEventModal integrado
export function ReportEventModal({ machineId, onClose }) {
  const { register, handleSubmit, watch, setValue } = useForm();
  const createMutation = useCreateMachineEvent(machineId);
  
  // Autocomplete de tipos
  const searchQuery = watch('eventTypeSearch');
  const { data: suggestions } = useSearchEventTypes(searchQuery);
  const { data: popularTypes } = usePopularEventTypes();
  
  const onSubmit = async (formData) => {
    await createMutation.mutateAsync({
      typeId: formData.selectedTypeId,      // Si seleccionó existente
      typeName: formData.newTypeName,       // Si creó nuevo
      title: formData.title,
      description: formData.description,
      metadata: formData.metadata ? JSON.parse(formData.metadata) : undefined
    });
    onClose();
  };
  
  return (
    <Modal>
      <form onSubmit={handleSubmit(onSubmit)}>
        <EventTypeAutocomplete
          suggestions={suggestions || popularTypes}
          onSelect={(type) => {
            if (type.isNew) {
              setValue('newTypeName', type.name);
              setValue('selectedTypeId', null);
            } else {
              setValue('selectedTypeId', type.id);
              setValue('newTypeName', null);
            }
          }}
        />
        {/* ... resto del formulario */}
        <Button type="submit" disabled={createMutation.isPending}>
          {createMutation.isPending ? 'Reportando...' : 'Reportar Evento'}
        </Button>
      </form>
    </Modal>
  );
}
```

**Filtros reactivos con URL sync:**
```tsx
// Sincronizar filtros con URL query params
export function EventHistoryScreen() {
  const [searchParams, setSearchParams] = useSearchParams();
  
  const filters = {
    typeId: searchParams.get('type') || '',
    search: searchParams.get('q') || '',
    dateFrom: searchParams.get('from') ? new Date(searchParams.get('from')) : null,
    dateTo: searchParams.get('to') ? new Date(searchParams.get('to')) : null,
    page: Number(searchParams.get('page')) || 1
  };
  
  const handleFilterChange = (newFilters) => {
    setSearchParams({
      type: newFilters.typeId || '',
      q: newFilters.search || '',
      from: newFilters.dateFrom?.toISOString() || '',
      to: newFilters.dateTo?.toISOString() || '',
      page: newFilters.page.toString()
    });
  };
  
  // ... resto del componente
}
```

**Testing end-to-end:**
1. Usuario navega a `/machines/:id/events`
2. Carga lista de eventos (GET /api/machines/:id/events)
3. Usuario filtra por tipo → URL actualizada → refetch automático
4. Usuario reporta nuevo evento:
   - Escribe "Limpieza profunda" en autocomplete
   - Tipo no existe → muestra opción "Crear tipo"
   - Submit → POST /api/machines/:id/events con `typeName: "Limpieza profunda"`
   - Backend crea MachineEventType + MachineEvent
   - Frontend: toast success + cache invalidado
   - Lista se actualiza automáticamente con nuevo evento
5. Todos los usuarios ahora tienen "Limpieza profunda" en su autocomplete

**Resultado:** Sistema funcional completo con crowdsourcing de tipos.

---

## **Integración con Otros Módulos**

### **QuickCheck → MachineEvent (Tarea 6.6)**

Cuando un QuickCheck resulta FAIL:

```typescript
// En ExecuteQuickCheckUseCase:
if (result === 'FAIL') {
  // 1. Obtener/crear tipo de evento sistemático
  let quickCheckFailType = await eventTypeRepository.findByName('QuickCheck Desaprobado');
  if (!quickCheckFailType) {
    quickCheckFailType = await createEventTypeUseCase.execute({
      name: 'QuickCheck Desaprobado',
      systemGenerated: true,  // ← Tipo del sistema
      createdBy: null
    });
  }
  
  // 2. Crear evento automático en historial de máquina
  await createMachineEventUseCase.execute({
    machineId: machineId,
    event: {
      typeId: quickCheckFailType.id,  // ← No enum, referencia dinámica
      title: `QuickCheck FAIL: ${machine.name}`,
      description: `QuickCheck ejecutado por ${technician.name} resultó en FAIL.\n` +
                   `Items reprobados: ${failedItems.join(', ')}.\n` +
                   `Score: ${score}% (${passedItems}/${totalItems} items aprobados).`,
      isSystemGenerated: true,
      createdBy: executorUserId,
      metadata: {
        quickCheckId: quickCheckId,
        failedItems: failedItems,        // ["Frenos", "Luces"]
        passedItems: passedItems,        // ["Motor", "Aceite"]
        score: score,                    // 45
        totalItems: totalItems,          // 20
        technicianName: technician.name
      }
    },
    requestingUserId: 'SYSTEM'  // Especial para eventos automáticos
  });
  
  // 3. Crear notificación (ya implementado Sprint #9)
  await addNotificationUseCase.execute({
    userId: machine.ownerId,
    notification: {
      notificationType: 'warning',
      message: `QuickCheck FAIL: ${machine.name} tiene ${failedCount} items reprobados. Revisar detalles.`,
      actionUrl: `/machines/${machineId}/quickchecks/${quickCheckId}`,
      sourceType: 'QUICKCHECK'
    }
  });
}
```

**Resultado:**
- ✅ Tipo "QuickCheck Desaprobado" creado automáticamente (solo primera vez)
- ✅ Evento guardado en `Machine.eventsHistory` con metadata completo
- ✅ Notificación enviada al owner
- ✅ Toast automático por Observer Pattern
- ✅ Historial de máquina muestra evento con badge "Automático"
- ✅ Click en evento → modal muestra metadata JSON con detalles del QuickCheck

---

## **Flujo Completo - Reportar Evento Manual**

```
1. Usuario navega a MachineDetailScreen
                ↓
2. Click en "Ver Historial" → EventHistoryScreen
                ↓
3. Click en "Reportar Evento" → ReportEventModal abre
                ↓
4. Usuario escribe en autocomplete "Mantenimiento"
                ↓
5. useSearchEventTypes() consulta GET /api/event-types/search?q=mantenimiento
                ↓
6. Backend: SearchEventTypesUseCase busca por normalizedName
                ↓
7. Retorna tipos existentes ordenados por timesUsed
                ↓
8. Usuario ve sugerencias: ["Mantenimiento Preventivo", "Mantenimiento Correctivo"]
                ↓
9a. [CASO A] Selecciona "Mantenimiento Preventivo" existente
                ↓
9b. [CASO B] Escribe "Mantenimiento de Aire Acondicionado" (nuevo)
    → Autocomplete muestra "Crear tipo 'Mantenimiento de Aire Acondicionado'"
                ↓
10. Usuario llena título, descripción, metadata opcional
                ↓
11. Click "Reportar Evento" (submit)
                ↓
12. useCreateMachineEvent() invoca POST /api/machines/:id/events
    Body: {
      typeId: "..." (caso A) o typeName: "..." (caso B),
      title: "...",
      description: "...",
      metadata: {...}
    }
                ↓
13. Backend: CreateMachineEventUseCase
                ↓
14a. [CASO A] Usa typeId existente, incrementa timesUsed
14b. [CASO B] Crea nuevo MachineEventType con CreateEventTypeUseCase
                ↓
15. MachineRepository.addEvent() persiste en Machine.eventsHistory
                ↓
16. Backend retorna 201 Created
                ↓
17. Frontend: toast.success('Evento reportado')
                ↓
18. TanStack Query invalida cache ['machine-events', machineId]
                ↓
19. EventList refetch automático → nuevo evento aparece
                ↓
20. [CASO B] Tipo nuevo ahora disponible para TODOS los usuarios
                ↓
21. Usuario empresa B escribe "Mantenimiento" en autocomplete
    → Ve "Mantenimiento de Aire Acondicionado" como sugerencia
                ↓
22. Crowdsourcing exitoso! 🎉
```

---

## **Flujo Completo - Evento Automático (QuickCheck FAIL)**

```
1. Usuario ejecuta QuickCheck con resultado FAIL
                ↓
2. ExecuteQuickCheckUseCase detecta fallo
                ↓
3. Obtiene/crea MachineEventType "QuickCheck Desaprobado" (systemGenerated: true)
                ↓
4. Invoca CreateMachineEventUseCase con isSystemGenerated: true
                ↓
5. MachineRepository.addEvent() persiste evento con metadata completo
                ↓
6. Invoca AddNotificationUseCase
                ↓
7. Notificación persiste en User.notifications
                ↓
8. Backend retorna success de QuickCheck execution
                ↓
9. Frontend polling (30s) detecta nueva notificación
                ↓
10. Observer Pattern dispara toast.warning()
                ↓
11. Usuario ve toast: "QuickCheck FAIL: Excavadora CAT-320..."
                ↓
12. Usuario navega a /machines/:id/events
                ↓
13. EventList muestra nuevo evento con badges:
    - "QuickCheck Desaprobado" (tipo)
    - "Automático" (origen sistema)
                ↓
14. Click en evento → EventDetailModal
                ↓
15. Modal muestra:
    - Título, descripción
    - Tipo de evento
    - Reportado por: "Sistema"
    - Metadata JSON pretty:
      {
        "quickCheckId": "...",
        "score": 45,
        "failedItems": ["Frenos", "Luces"],
        "technicianName": "Juan Pérez"
      }
                ↓
16. Trazabilidad completa: QuickCheck → Evento → Metadata → Detalles
```

---

## **Criterios de Éxito**

✅ **Backend:**
- [ ] **Tarea 4.2a:** Integración Domain + Persistence
  - [ ] Machine.eventsHistory implementado como subdocumento
  - [ ] MachineEventType colección independiente verificada
  - [ ] Métodos addEvent, getMachineEvents en MachineRepository
  - [ ] Schemas Zod con validaciones
  - [ ] Índices compuestos MongoDB
  - [ ] Compilación exitosa

- [ ] **Tarea 4.2b:** API REST funcional
  - [ ] 5 Use Cases: Create, Get, CreateType, SearchTypes, GetPopularTypes
  - [ ] 2 controllers: MachineEventController, EventTypeController
  - [ ] 4 endpoints: POST/GET /events, GET /search, GET /popular
  - [ ] Validación ownership + shared access
  - [ ] Crowdsourcing: crear tipo on-the-fly funciona
  - [ ] Testing con Postman/curl

✅ **Frontend:**
- [ ] **Tarea 4.2c:** UI completa
  - [ ] EventHistoryScreen con breadcrumbs
  - [ ] Filtros: tipo, dateRange, search
  - [ ] EventList con items
  - [ ] EventDetailModal con metadata pretty-printed
  - [ ] ReportEventModal con autocomplete de tipos
  - [ ] EventTypeAutocomplete con allowCreate

- [ ] **Tarea 4.2d:** Integración funcional
  - [ ] useMachineEvents() con polling 60s
  - [ ] useCreateMachineEvent() con invalidación
  - [ ] useSearchEventTypes() para autocomplete
  - [ ] usePopularEventTypes() para sugerencias iniciales
  - [ ] Filtros reactivos con URL sync
  - [ ] Testing e2e: reportar tipo nuevo → disponible para todos

✅ **Integración:**
- [ ] **Tarea 6.6:** QuickCheck FAIL genera evento + notificación
- [ ] Tipo sistemático "QuickCheck Desaprobado" creado automáticamente
- [ ] Evento con metadata completo en historial
- [ ] Flujo e2e: QC fail → tipo creado → evento guardado → notificación → toast

---

## **Estimación Total**

| Tarea | Horas | Descripción |
|-------|-------|-------------|
| 4.2a | 5hs | Domain + Contracts + Persistence (entidades YA existen) |
| 4.2b | 7hs | Application Layer Backend (5 Use Cases + 2 Controllers) |
| 4.2c | 6hs | Frontend UI Components (con autocomplete) |
| 4.2d | 6hs | Frontend Integration (TanStack Query + URL sync) |
| 6.6 | 5hs | QuickCheck → MachineEvent + Notification (actualizada) |
| **TOTAL** | **29hs** | Sistema completo de eventos con crowdsourcing |

**Reducción:** -3hs vs diseño anterior (32hs) por simplificación de estructura (sin category, severity, enums)

---

## **Ventajas del Diseño Final**

✅ **Simplicidad:**
- Sin enums hardcodeados → menos código, menos mantenimiento
- Sin category/severity ambiguos → estructura más clara
- MachineEventType dinámico → escalabilidad infinita

✅ **Flexibilidad:**
- Usuarios crean sus propios tipos → UX personalizada
- Metadata JSON → extensible sin cambios de schema
- Crowdsourcing orgánico → catálogo evoluciona naturalmente

✅ **Escalabilidad:**
- No requiere redeploy para nuevos tipos
- timesUsed permite ordenar por popularidad
- normalizedName evita duplicados ("mantenimiento" = "Mantenimiento")

✅ **Experiencia de Usuario:**
- Autocomplete inteligente con sugerencias populares
- Crear tipo on-the-fly sin fricción
- Tipos más usados aparecen primero
- Trazabilidad completa con metadata

---

## **Próximos Pasos (Post-MVP)**

1. **Adjuntos:** Permitir subir fotos/documentos en eventos
2. **Analytics:** Dashboard con métricas por tipo de evento
3. **Templates:** Pre-llenar descripción según tipo (ej: template "Mantenimiento Preventivo")
4. **Workflow:** Eventos críticos requieren aprobación
5. **Exportar:** Generar reporte PDF del historial
6. **Notificaciones selectivas:** Usuario elige qué tipos de eventos notificar
7. **Integración Alertas:** Alertas vencidas crean eventos automáticamente
