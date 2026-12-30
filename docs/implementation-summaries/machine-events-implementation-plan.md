# Machine Events System - Implementation Plan

## Executive Summary

**Sprint:** #10  
**Feature:** Machine Events System  
**Purpose:** Track machine history with automatic system-generated events and manual user-reported events  
**Architecture Decision:** Separate collection (not embedded) for scalability and cross-machine analytics

## Current State Analysis

### ✅ What EXISTS (Foundation Complete)

#### Domain Layer
- **MachineEvent Entity** (280 lines) - `packages/domain/src/entities/machine-event/machine-event.entity.ts`
  - Factory methods: `createUserEvent()`, `createSystemEvent()`
  - Validation: title max 200 chars, description max 2000 chars
  - Methods: `toPublicInterface()`, metadata support (JSON)
  - Value Objects: Uses `MachineId`, `UserId`, `MachineEventTypeId`

- **MachineEventType Entity** (233 lines) - `packages/domain/src/entities/machine-event-type/machine-event-type.entity.ts`
  - Crowdsourcing pattern with `normalizedName` (lowercase, no accents)
  - Popularity tracking: `timesUsed` counter
  - Fields: `name`, `description`, `systemGenerated` flag, `deletedAt` (soft delete)

- **Repository Ports** - `packages/domain/src/ports/`
  - `IMachineEventRepository`: 12 methods (findById, findByMachineId, save, delete, etc.)
  - `IMachineEventTypeRepository`: 11 methods (CRUD + search + popular + increment)

#### Contracts Layer
- **Machine Event Schemas** - `packages/contracts/src/machine-event.contract.ts`
  - 8 Zod schemas: Create, List (with filters), GetById, Delete
  - Validation: title 1-200 chars, description 1-2000 chars, metadata as JSON

- **Machine Event Type Schemas** - `packages/contracts/src/machine-event-type.contract.ts`
  - 7 schemas: CRUD + Search + Popular + IncrementUsage
  - All exported in `index.ts`

#### Persistence Layer (Models Only)
- **Mongoose Models** - `packages/persistence/src/models/`
  - `MachineEventModel` with compound indexes:
    - `{machineId: 1, createdAt: -1}` for chronological queries
    - `{typeId: 1, machineId: 1}` for filtering by type
    - Text index for search functionality
  - `MachineEventTypeModel` with indexes on `normalizedName` and `timesUsed`

### ❌ What's MISSING (Needs Implementation)

#### Persistence Layer (Implementations)
- ❌ `MachineEventMapper` - Convert Document ↔ Entity
- ❌ `MachineEventTypeMapper` - Convert Document ↔ Entity
- ❌ Repository implementations are **STUBS** (all methods return `INCOMPLETE_IMPLEMENTATION` errors)
  - Lines 28, 44, 151 in `machine-event.repository.ts`
  - All CRUD operations need implementation

#### Backend Application Layer
- ❌ No `apps/backend/src/application/machine-event/` folder exists
- ❌ No use cases implemented
- ❌ No controllers for Machine Events API
- ❌ No routes registered in `routes/index.ts`

#### Frontend
- ❌ No screens/components for event history
- ❌ `machineService.ts` has methods (lines 125-135) but endpoints don't exist yet

---

## Implementation Plan (8 Steps)

### Phase 1: Persistence Layer (Week 1, Days 1-2)

#### Step 1: Create Mappers
**Files to Create:**
- `packages/persistence/src/mappers/machine-event.mapper.ts`
- `packages/persistence/src/mappers/machine-event-type.mapper.ts`

**Pattern to Follow:** `machine.mapper.ts` (lines 17-120)

**MachineEventMapper Methods:**
```typescript
toEntity(doc: IMachineEventDocument): Result<MachineEvent, DomainError>
toDocument(entity: MachineEvent): Partial<IMachineEventDocument>
toEntityArray(docs: IMachineEventDocument[]): MachineEvent[]
```

**Key Conversions:**
- `_id` (ObjectId) ↔ `id` (MachineEventId)
- `machineId` (ObjectId) ↔ `machineId` (MachineId)
- `createdBy` (ObjectId | null) ↔ `createdBy` (UserId | undefined)
- `typeId` (ObjectId) ↔ `typeId` (MachineEventTypeId)
- `metadata` (any) → Validate JSON structure
- Handle `deletedAt` (soft delete) - skip deleted documents

**MachineEventTypeMapper Methods:**
```typescript
toEntity(doc: IMachineEventTypeDocument): Result<MachineEventType, DomainError>
toDocument(entity: MachineEventType): Partial<IMachineEventTypeDocument>
toEntityArray(docs: IMachineEventTypeDocument[]): MachineEventType[]
```

**Export:** Uncomment lines 7-9 in `packages/persistence/src/mappers/index.ts`

#### Step 2: Implement Repository Methods
**Files to Modify:**
- `packages/persistence/src/repositories/machine-event.repository.ts`
- `packages/persistence/src/repositories/machine-event-type.repository.ts`

**MachineEventRepository Methods to Implement:**
1. `findById(id)` - Find by _id, map to entity
2. `findByMachineId(machineId, options)` - Query with filters + pagination + sorting
3. `save(event)` - insertMany or findByIdAndUpdate
4. `delete(id)` - Soft delete: set `deletedAt`
5. `findByTypeId(typeId, options)` - For analytics
6. `countByMachineId(machineId, filters)` - For pagination total

**MachineEventTypeRepository Methods to Implement:**
1. `findById(id)` - Find by _id
2. `findByNormalizedName(name)` - For get-or-create pattern
3. `save(type)` - insertMany or update
4. `searchByTerm(term, limit)` - Text search for autocomplete (return top N)
5. `getPopular(limit)` - Sort by `timesUsed DESC`, limit N
6. `incrementUsage(id)` - Atomic `$inc: {timesUsed: 1}`

**Error Handling Pattern:**
- Use `Result<T, DomainError>` for operations that can fail
- Return empty arrays for list operations (never throw)
- Log errors but don't propagate for non-critical operations

---

### Phase 2: Backend Application Layer (Week 1, Days 3-4)

#### Step 3: Create Use Cases
**Folder to Create:** `apps/backend/src/application/machine-event/`

**Use Cases to Implement:**

1. **CreateMachineEventUseCase**
   - Validate user has access to machine (ownership check)
   - Get-or-create event type (if user provides custom type name)
   - Create event entity with factory method
   - Save event
   - Increment type usage counter
   - Emit domain event: `MACHINE_EVENT_CREATED`
   - **Fire-and-forget pattern** (like notifications)

2. **GetMachineEventsUseCase**
   - Accept filters: `typeId`, `startDate`, `endDate`, `isSystemGenerated`
   - Accept pagination: `page`, `limit`
   - Sort: `createdAt DESC` (newest first)
   - Return paginated response with `items[]`, `total`, `page`, `limit`, `totalPages`

3. **GetOrCreateEventTypeUseCase**
   - Input: `name` (user-provided string)
   - Normalize: lowercase + remove accents
   - Search by `normalizedName`
   - If exists: return existing type
   - If not exists: create new type with `systemGenerated: false`, `timesUsed: 0`
   - This enables crowdsourcing pattern (users create types organically)

4. **SearchEventTypesUseCase**
   - Input: `searchTerm` (for autocomplete)
   - Text search on `name` and `description`
   - Return top 10 matches sorted by `timesUsed DESC`
   - Used for frontend autocomplete component

5. **GetPopularEventTypesUseCase**
   - Return top N types (default 20) sorted by `timesUsed DESC`
   - Used for "Tipos Populares" quick selection in UI

**Dependency Injection:**
- Inject `IMachineEventRepository`, `IMachineEventTypeRepository`, `IMachineRepository` (for ownership check)

**Export:** Create `index.ts` exporting all use cases

#### Step 4: Create Controllers & Routes
**Files to Create:**
- `apps/backend/src/controllers/machine-event.controller.ts`
- `apps/backend/src/routes/machine-event.routes.ts`
- `apps/backend/src/controllers/event-type.controller.ts`
- `apps/backend/src/routes/event-type.routes.ts`

**MachineEventController Endpoints:**

1. **POST /machines/:id/events**
   - Body: `{typeId?, typeName?, title, description?, metadata?}`
   - Auth: Required
   - Ownership validation: User must own machine
   - Swagger: Document request/response schemas
   - Response: 201 Created with event object

2. **GET /machines/:id/events**
   - Query params: `typeId`, `startDate`, `endDate`, `isSystemGenerated`, `page`, `limit`
   - Auth: Required
   - Ownership validation: User must own machine
   - Swagger: Document filters and pagination
   - Response: 200 OK with paginated list

3. **DELETE /machines/:machineId/events/:eventId**
   - Auth: Required
   - Ownership validation: User must own machine
   - Soft delete only
   - Response: 204 No Content

**EventTypeController Endpoints:**

1. **GET /event-types/search**
   - Query params: `q` (search term), `limit` (default 10)
   - Auth: Required
   - For autocomplete functionality
   - Response: 200 OK with array of types

2. **GET /event-types/popular**
   - Query params: `limit` (default 20)
   - Auth: Required
   - For quick selection UI
   - Response: 200 OK with array of popular types

**Route Registration:**
Modify `apps/backend/src/routes/index.ts`:
```typescript
import machineEventRoutes from './machine-event.routes';
import eventTypeRoutes from './event-type.routes';

router.use('/machines', machineEventRoutes);
router.use('/event-types', eventTypeRoutes);
```

---

### Phase 3: Integration & Seeding (Week 1, Day 5)

#### Step 5: QuickCheck Integration
**File to Modify:** `apps/backend/src/application/quickcheck/add-quickcheck.use-case.ts`

**Integration Point:** After line 130 (after QuickCheck is saved)

**Logic:**
1. Get-or-create system event type: "QuickCheck Completado"
2. Create system event with:
   - `isSystemGenerated: true`
   - `title: "QuickCheck Completado"`
   - `description: Auto-generated`
   - `metadata: {quickCheckResult: 'approved' | 'disapproved', itemsCount: N}`
3. **Fire-and-forget** (don't await, don't fail QuickCheck if event fails)

**Cross-Feature Integration (Task 6.6):**
If QuickCheck result === 'disapproved':
- Create machine event (above)
- Create notification (existing logic)
- Both use fire-and-forget pattern

#### Step 6: Seed Initial Event Types
**File to Create:** `packages/persistence/src/seeds/seed-machine-event-types.ts`

**System Event Types to Seed:**
1. "QuickCheck Completado" - `systemGenerated: true`
2. "Mantenimiento Iniciado"
3. "Mantenimiento Completado"
4. "Reparación Iniciada"
5. "Reparación Completada"
6. "Falla Detectada"
7. "Máquina Fuera de Servicio"

**Execution:**
- Add to startup script or run manually: `pnpm seed:event-types`
- Use upsert logic (findOneAndUpdate with upsert: true) to avoid duplicates

---

### Phase 4: Frontend (Week 2)

#### Step 7: Create Screens & Components
**Screens to Create:**

1. **EventHistoryScreen.tsx** - `apps/frontend/src/screens/machine/EventHistoryScreen.tsx`
   - Route: `/machines/:id/events`
   - Accessed from: "Ver Historial de Eventos" button in MachineDetailScreen
   - Layout: List of EventCard components + filters + pagination
   - Filters: Event type dropdown, date range picker, "Solo Sistema" toggle

2. **ReportEventModal.tsx** - `apps/frontend/src/components/machine/ReportEventModal.tsx`
   - Trigger: "Reportar Evento" button in EventHistoryScreen
   - Form fields:
     - EventTypeAutocomplete (search + create)
     - Title (required, max 200)
     - Description (optional, max 2000)
     - Metadata (optional JSON editor or key-value pairs)
   - Submit: POST /machines/:id/events

**Components to Create:**

1. **EventCard.tsx** - Preview card showing:
   - Type badge (color-coded: system vs user)
   - Title + timestamp
   - Description (truncated to 100 chars)
   - "Ver Detalles" button → Opens EventDetailModal

2. **EventDetailModal.tsx** - Full event view:
   - All fields (type, title, description, created by, timestamp)
   - Metadata as formatted JSON viewer
   - Delete button (if user-generated + user is owner)

3. **EventTypeAutocomplete.tsx** - Debounced search:
   - Search endpoint: GET /event-types/search?q=term
   - Show popular types by default (GET /event-types/popular)
   - Allow creating new type if no match found

#### Step 8: ViewModels & Hooks
**ViewModels to Create:**

1. **useEventHistoryViewModel.ts**
   - State: filters, pagination, selectedEvent (for modal)
   - Methods: applyFilters(), nextPage(), prevPage(), openEventDetail()

2. **useReportEventViewModel.ts**
   - Form state: typeId/typeName, title, description, metadata
   - Validation: Zod schema
   - Submit: Calls createMachineEvent mutation
   - Reset form on success

**Hooks to Create:**

1. **useMachineEvents(machineId, filters, page)** - TanStack Query
   - Query key: `['machineEvents', machineId, filters, page]`
   - Endpoint: GET /machines/:id/events
   - RefetchInterval: 60000 (1 minute) for real-time-ish updates
   - Pagination support

2. **useEventTypes(searchTerm)** - TanStack Query
   - Query key: `['eventTypes', searchTerm]`
   - Endpoint: GET /event-types/search?q=term
   - Debounce: 300ms
   - For autocomplete

3. **useCreateMachineEvent(machineId)** - TanStack Mutation
   - Endpoint: POST /machines/:id/events
   - OnSuccess: Invalidate `machineEvents` query + show toast
   - OnError: Show error toast

**Navigation:**
Modify `MachineDetailScreen.tsx`:
- Add "Ver Historial de Eventos" button in actions section
- Navigate to `/machines/:id/events` route

---

## Architecture Decisions

### 1. Separate Collection vs Embedded Subdocument

**Decision:** Use separate `machine_events` collection (current implementation)

**Reasoning:**
- ✅ Events are unbounded historical data (can grow indefinitely)
- ✅ Avoid MongoDB 16MB document size limit
- ✅ Enable cross-machine analytics and reports
- ✅ Independent indexing for fast queries
- ✅ Simpler pagination and filtering

**Comparison with QuickCheck (Embedded):**
- QuickCheck: Bounded history (last 10 stored), small documents → Embedded works
- Events: Unbounded history, need cross-machine queries → Separate collection required

**Implication:**
- DO NOT add `eventsHistory` field to `IMachine` interface
- Query events separately via `MachineEventRepository`

### 2. Event Type Pattern: Crowdsourcing + System Types

**Strategy:**
- **System types**: Pre-seeded, `systemGenerated: true`, cannot be deleted
- **User types**: Created organically, `systemGenerated: false`, popularity tracked

**Benefits:**
- Users can create custom event types without admin intervention
- Popular user-created types emerge naturally (Netflix-style recommendations)
- System guarantees core types always exist

**Implementation:**
- GetOrCreateEventTypeUseCase enables seamless type creation
- `normalizedName` prevents duplicates (e.g., "Reparación" and "reparacion" are same)
- `timesUsed` counter enables popularity sorting

### 3. Fire-and-Forget Pattern

**Where Applied:**
- QuickCheck → Machine Event creation
- Machine Event creation → Domain event emission

**Reasoning:**
- Event creation should never block primary operations
- Silent failures acceptable (events are audit trail, not critical path)
- Follows notification system pattern

**Implementation:**
```typescript
// Fire-and-forget example
this.createMachineEvent(data).catch(err => {
  logger.error('Failed to create machine event', err);
  // Don't throw - let primary operation succeed
});
```

---

## Testing Strategy

### Unit Tests
- **Mappers**: Test Document ↔ Entity conversion, handle null fields, soft delete filtering
- **Use Cases**: Mock repositories, test business logic, validation errors
- **Entities**: Test factory methods, validation constraints

### Integration Tests
- **Repositories**: Test MongoDB queries with real database, verify indexes used
- **Controllers**: Test HTTP endpoints with Supertest, auth middleware, ownership validation

### E2E Tests (Postman/Newman)
1. Create system event via QuickCheck completion
2. Create user event via POST /machines/:id/events
3. List events with filters (type, date range)
4. Search event types for autocomplete
5. Get popular event types
6. Delete user-created event

---

## Dependencies & Prerequisites

### Implementation Order (STRICT)
1. ✅ Domain entities (already complete)
2. ✅ Contracts (already complete)
3. ✅ Persistence models (already complete)
4. ⏳ **Next:** Mappers (no dependencies)
5. ⏳ Repository implementations (depends on: mappers)
6. ⏳ Use cases (depends on: repositories)
7. ⏳ Controllers & routes (depends on: use cases)
8. ⏳ QuickCheck integration (depends on: use cases)
9. ⏳ Seeding (depends on: repositories)
10. ⏳ Frontend (depends on: backend endpoints working)

### External Dependencies
- MongoDB indexes already defined in models (no migration needed)
- TanStack Query already configured in frontend
- Zod schemas already exported from contracts
- Domain event system already exists (for `MACHINE_EVENT_CREATED`)

---

## Success Criteria

### Backend
- ✅ All repository methods return real data (no `INCOMPLETE_IMPLEMENTATION` errors)
- ✅ POST /machines/:id/events creates events with validation
- ✅ GET /machines/:id/events returns paginated, filtered list
- ✅ QuickCheck completion auto-creates system event (fire-and-forget)
- ✅ Event type autocomplete works with <300ms response time
- ✅ Popular types endpoint returns top 20 by usage

### Frontend
- ✅ Event history screen renders with filters + pagination
- ✅ User can report custom events with autocomplete type selection
- ✅ Event cards display system vs user badges
- ✅ Event detail modal shows all metadata
- ✅ Real-time updates (60s refetch interval)

### Data Quality
- ✅ No duplicate event types (normalizedName constraint)
- ✅ Soft delete works (events marked deleted, not removed)
- ✅ Indexes used in all queries (verify with MongoDB explain)
- ✅ Metadata JSON is valid (Zod validation)

---

## Timeline Estimate

### Week 1: Backend (5 days)
- Day 1-2: Mappers + Repository implementations + unit tests
- Day 3-4: Use cases + Controllers/Routes + integration tests
- Day 5: QuickCheck integration + Seeding + E2E tests

### Week 2: Frontend (3-5 days)
- Day 1-2: Screens + Components (EventHistoryScreen, ReportEventModal, EventCard)
- Day 3: ViewModels + Hooks (TanStack Query setup)
- Day 4: Navigation + Polish (responsive design, loading states)
- Day 5: E2E testing + Bug fixes

**Total Estimate:** 8-10 working days

---

## Risk Mitigation

### Risk 1: QuickCheck Integration Breaks
**Mitigation:** Use fire-and-forget pattern (silent failures)
**Rollback:** Feature flag to disable event creation

### Risk 2: Unbounded Event Growth
**Mitigation:** MongoDB TTL index for auto-deletion after N days (optional)
**Monitoring:** Dashboard showing events/machine ratio

### Risk 3: Event Type Explosion (Too Many User Types)
**Mitigation:** 
- Admin dashboard to merge duplicate types
- Normalize names to prevent minor variations
- Limit autocomplete to popular types only

### Risk 4: Performance Degradation
**Mitigation:**
- Compound indexes already defined
- Pagination enforced (max 100 items per page)
- Cache popular types for 1 hour

---

## References

### Pattern Sources
- **Notification System**: Fire-and-forget, domain events, silent errors
- **MachineType System**: Crowdsourcing pattern, popularity tracking
- **Machine Mapper**: Document ↔ Entity conversion pattern
- **QuickCheck Embedded**: Comparison for architecture decision

### Related Documentation
- [Real-time Notification System](./Real-time-Notification-System.md)
- [Clean Architecture Flow](./clean-architecture-flow.md)
- [Machine Events System Architecture](./machine-events-system-architecture.md)

### Code Locations
- Domain: `packages/domain/src/entities/machine-event/`
- Contracts: `packages/contracts/src/machine-event.contract.ts`
- Persistence: `packages/persistence/src/models/machine-event.model.ts`
- Backend Constants: `apps/backend/src/constants/notification-messages.constants.ts` (lines with machine event keys)

---

## Next Steps

1. **Review this plan** with team/stakeholders
2. **Refine domain layer** (models, contracts, repos) - Focus on /packages scope
3. **Start implementation** with Phase 1: Mappers
4. **Iterate** based on feedback and testing results

---

**Document Version:** 1.0  
**Created:** December 25, 2025  
**Author:** GitHub Copilot (Based on comprehensive codebase analysis)  
**Status:** Planning - Pending Implementation
