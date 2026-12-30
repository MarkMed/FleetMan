# Spare Parts CRUD Implementation Summary

**Sprint:** #15/16  
**Task:** 7.1 - Alta/edición repuesto (RF-012/014)  
**Status:** ✅ COMPLETED (Backend Only)  
**Date:** 2025-01-XX

## Overview

Implemented complete backend CRUD system for spare parts management with owner-only access control. The spare part entity is stored as an independent collection (not subdocument) with reference to machine ID.

## Architecture Decisions

### Independent Entity Pattern
- **NOT subdocument** (unlike MaintenanceAlarm)
- Own MongoDB collection with machineId reference
- Similar to MachineType pattern
- Rationale: User requirement - "debe generar su propio documento y debe tener un id de máquina asociado"

### Entity Structure
```typescript
ISparePart {
  id: string
  name: string          // 2-200 chars
  serialId: string      // 1-100 chars, unique per machine
  amount: number        // integer >= 0
  machineId: string     // reference to Machine
  createdAt: Date
  updatedAt: Date
}
```

### Access Control
- **Owner-only**: All operations validate `machine.ownerId.getValue() === userId`
- JWT authentication required on all endpoints
- No admin override capabilities in v0.0.1

## Implementation Details

### 1. Domain Layer (`packages/domain`)
**File:** `src/models/spare-part.types.ts`
- ISparePart interface with future enhancement TODOs
- Fields: id, name, serialId, amount, machineId, createdAt, updatedAt
- Future fields commented: partNumber, manufacturer, supplier, unitCost, lastUsedAt

**Exports:**
- `models/interfaces.ts` - Added ISparePart export
- `index.ts` - Re-exported ISparePart

### 2. Persistence Layer (`packages/persistence`)

**File:** `src/models/spare-part.model.ts`
- Mongoose schema with validation rules:
  - name: 2-200 chars, trimmed, required
  - serialId: 1-100 chars, trimmed, required
  - amount: integer >= 0, default 0, required
  - machineId: string, indexed, required
- Timestamps: auto createdAt/updatedAt
- Indexes:
  - `{machineId: 1, name: 1}` - sorted listings
  - `{machineId: 1, serialId: 1}` - duplicate detection
- Virtual: `id` getter (maps from `_id`)

**File:** `src/mappers/spare-part.mapper.ts`
- Bidirectional conversion: Mongoose ↔ Domain
- Methods:
  - `toDomain(doc)` - Document → ISparePart
  - `toDocument(domain)` - ISparePart → CreateSparePartData
  - `toDomainArray(docs)` - Batch conversion
  - `toUpdateDocument(updates)` - Partial updates

**File:** `src/repositories/spare-part.repository.ts`
- Full CRUD operations:
  - `findById(id)` - Get single part
  - `findByMachineId(machineId)` - List all parts for machine
  - `findByMachineAndSerialId(machineId, serialId)` - Duplicate check
  - `create(data)` - Insert new part
  - `update(id, updates)` - Update with duplicate validation
  - `delete(id)` - Soft/hard delete
  - `deleteByMachineId(machineId)` - Cascade deletion utility
  - `countByMachineId(machineId)` - Count parts for machine
- Logging: Uses console.log/error/warn (no logger dependency)

### 3. Contracts Layer (`packages/contracts`)

**File:** `src/spare-part.contract.ts`
- Zod schemas for validation:
  - `CreateSparePartRequestSchema` - name, serialId, amount, machineId (all required)
  - `UpdateSparePartRequestSchema` - Partial, at least one field required
- Response wrappers:
  - `CreateSparePartResponseSchema` - 201 Created
  - `GetSparePartResponseSchema` - 200 OK
  - `ListSparePartsResponseSchema` - 200 OK with array
  - `UpdateSparePartResponseSchema` - 200 OK
  - `DeleteSparePartResponseSchema` - 200 OK
  - `ErrorResponseSchema` - 4xx/5xx errors
- TypeScript types exported from schemas

### 4. Application Layer (`apps/backend/src/application/spare-parts`)

**Use Cases:**
1. **CreateSparePartUseCase** - Validates machine exists, owner access, creates part
2. **ListSparePartsUseCase** - Lists all parts for machine, owner-only
3. **GetSparePartUseCase** - Gets single part details, owner validation
4. **UpdateSparePartUseCase** - Updates part, checks duplicate serialId (machineId immutable)
5. **DeleteSparePartUseCase** - Permanent deletion, owner validation

**Common Pattern:**
```typescript
1. Validate sparePart exists (for update/delete/get)
2. Fetch associated machine
3. Validate machine.ownerId.getValue() === userId
4. Perform operation
5. Return result
```

### 5. Controller Layer (`apps/backend/src/controllers`)

**File:** `spare-part.controller.ts`
- HTTP request handling with error mapping:
  - "Machine not found" → 404 MACHINE_NOT_FOUND
  - "Access denied" → 403 ACCESS_DENIED
  - "already exists" (serialId) → 409 DUPLICATE_SERIAL_ID
  - Validation errors → 400 VALIDATION_ERROR
  - Generic errors → 500 INTERNAL_ERROR
- Methods: create, listByMachine, getById, update, delete
- All methods extract `userId` from `req.user.userId` (JWT)

### 6. Routes Layer (`apps/backend/src/routes`)

**File:** `spare-parts.routes.ts`
- RESTful API at `/api/spare-parts`:
  - `POST /` - Create spare part
  - `GET /machine/:machineId` - List parts by machine
  - `GET /:id` - Get single part
  - `PATCH /:id` - Update part
  - `DELETE /:id` - Delete part
- All routes protected by `authMiddleware`
- Validation:
  - POST uses `validateBody(CreateSparePartRequestSchema)`
  - PATCH uses `validateBody(UpdateSparePartRequestSchema)`
  - GET/DELETE no validation (IDs in URL)
- Complete Swagger/OpenAPI documentation with examples

**File:** `index.ts`
- Mounted at `/spare-parts` in main router

## API Endpoints

### POST /api/spare-parts
**Create new spare part**
- Auth: Required (Bearer token)
- Body: `{name, serialId, amount, machineId}`
- Response: 201 Created with spare part data
- Errors: 400 (validation), 403 (not owner), 404 (machine not found), 409 (duplicate serialId)

### GET /api/spare-parts/machine/:machineId
**List all spare parts for a machine**
- Auth: Required
- Response: 200 OK with `{spareParts: ISparePart[]}`
- Errors: 403 (not owner), 404 (machine not found)

### GET /api/spare-parts/:id
**Get single spare part details**
- Auth: Required
- Response: 200 OK with spare part data
- Errors: 403 (not owner), 404 (not found)

### PATCH /api/spare-parts/:id
**Update spare part**
- Auth: Required
- Body: `{name?, serialId?, amount?}` (at least one required, machineId immutable)
- Response: 200 OK with updated data
- Errors: 400 (validation), 403 (not owner), 404 (not found), 409 (duplicate serialId)

### DELETE /api/spare-parts/:id
**Delete spare part permanently**
- Auth: Required
- Response: 200 OK with `{success: true}`
- Errors: 403 (not owner), 404 (not found)

## Database Indexes

```javascript
// Sorted listings by machine
{machineId: 1, name: 1}

// Duplicate serialId detection
{machineId: 1, serialId: 1}
```

## Validation Rules

### Name
- Type: String
- Min length: 2 characters
- Max length: 200 characters
- Required: Yes
- Trimmed: Yes

### Serial ID
- Type: String
- Min length: 1 character
- Max length: 100 characters
- Required: Yes
- Trimmed: Yes
- Unique per machine: Yes

### Amount
- Type: Integer
- Min value: 0
- Required: Yes
- Default: 0

### Machine ID
- Type: String (MongoDB ObjectId)
- Required: Yes
- Must reference existing Machine

## Error Handling

| Scenario | HTTP Status | Error Code |
|----------|-------------|------------|
| Validation failed | 400 | VALIDATION_ERROR |
| Not authenticated | 401 | UNAUTHORIZED |
| Not machine owner | 403 | ACCESS_DENIED |
| Machine not found | 404 | MACHINE_NOT_FOUND |
| Spare part not found | 404 | NOT_FOUND |
| Duplicate serialId | 409 | DUPLICATE_SERIAL_ID |
| Internal error | 500 | INTERNAL_ERROR |

## Build Status

✅ **packages/domain** - Built successfully (103 KB)  
✅ **packages/contracts** - Built successfully (65 KB)  
✅ **packages/persistence** - Built successfully (165 KB)  
✅ **apps/backend** - Built successfully

## Testing Status

⏳ **Pending manual testing** with Thunder Client/Postman
- Create spare part
- List by machine
- Get single part
- Update part (including duplicate serialId check)
- Delete part
- Owner-only access control validation

## Future Enhancements (Deferred)

### v0.0.2 Features (Commented in code)
- Low stock alerts (`minStockLevel`, `maxStockLevel`)
- Part details (`partNumber`, `manufacturer`, `supplier`)
- Cost tracking (`unitCost`, `totalValue`)
- Usage tracking (`lastUsedAt`, `usageCount`)
- Photo attachments (`photoUrl`)
- Location tracking (`location`, `storageZone`)

### Integrations (Deferred per user requirement)
- ❌ MachineEvent integration (spare part usage events)
- ❌ MaintenanceAlarm integration (parts required for maintenance)
- ❌ Inventory management (stock alerts, reorder points)

### Frontend (Deferred to later sprint)
- ❌ Spare parts listing table
- ❌ Create/edit forms
- ❌ Delete confirmation modals
- ❌ Search and filters

## Issues Encountered & Solutions

### Issue 1: Logger Import Cross-Package Dependency
**Problem:** SparePartRepository imported logger from `apps/backend`  
**Solution:** Replaced all `logger.info/error/warn` with `console.log/error/warn`

### Issue 2: File Corruption from Multiple String Replacements
**Problem:** 7 consecutive replace operations overlapped, creating 93 TypeScript errors  
**Solution:** Manually rewrote corrupted methods (update, delete, deleteByMachineId, countByMachineId)

### Issue 3: Machine Entity Access Pattern
**Problem:** Used `machine.getOwnerId()` but entity uses property getter  
**Solution:** Changed to `machine.ownerId.getValue()` (UserId is value object)

### Issue 4: Validation Middleware Import
**Problem:** Used non-existent `zodValidationMiddleware`  
**Solution:** Changed to `validateBody` from validation.middleware.ts

## User Requirements Compliance

✅ **Backend only** - "por ahora cubriremos backend y demás capas exceptuando el frontend"  
✅ **No integrations** - "nada de integrar con nada. Es un modulo independiente"  
✅ **No feature creep** - "NADA DE FEATURE-CREEP!! Solo el usuario loggeado podrá hacer CRUD"  
✅ **Independent entity** - "debe generar su propio documento y debe tener un id de máquina asociado"  
✅ **Simple structure** - `{name, serialId, amount}` plus machineId reference

## Files Created (13 total)

### Domain Layer
1. `packages/domain/src/models/spare-part.types.ts`

### Persistence Layer
2. `packages/persistence/src/models/spare-part.model.ts`
3. `packages/persistence/src/mappers/spare-part.mapper.ts`
4. `packages/persistence/src/repositories/spare-part.repository.ts`

### Contracts Layer
5. `packages/contracts/src/spare-part.contract.ts`

### Application Layer
6. `apps/backend/src/application/spare-parts/create-spare-part.use-case.ts`
7. `apps/backend/src/application/spare-parts/list-spare-parts.use-case.ts`
8. `apps/backend/src/application/spare-parts/get-spare-part.use-case.ts`
9. `apps/backend/src/application/spare-parts/update-spare-part.use-case.ts`
10. `apps/backend/src/application/spare-parts/delete-spare-part.use-case.ts`
11. `apps/backend/src/application/spare-parts/index.ts`

### Controller & Routes
12. `apps/backend/src/controllers/spare-part.controller.ts`
13. `apps/backend/src/routes/spare-parts.routes.ts`

## Files Modified (6 total)

1. `packages/domain/src/models/interfaces.ts` - Added ISparePart export
2. `packages/domain/src/index.ts` - Re-exported ISparePart
3. `packages/persistence/src/models/index.ts` - Added spare-part.model export
4. `packages/persistence/src/repositories/index.ts` - Added SparePartRepository export
5. `packages/contracts/src/index.ts` - Added spare-part.contract export
6. `apps/backend/src/routes/index.ts` - Mounted spare-parts routes

## Next Steps

1. **Manual Testing** - Verify all CRUD operations via Thunder Client/Postman
2. **Frontend Implementation** - Defer to Sprint #16+ per user
3. **Integration Work** - Defer per user requirement ("nada de integrar")
4. **Documentation** - Update API documentation with spare parts endpoints

## Conclusion

✅ **Sprint #15/16 Task 7.1 (Backend) COMPLETE**

The spare parts CRUD backend is fully implemented with:
- Complete domain model and persistence layer
- Full CRUD REST API with Swagger docs
- Owner-only access control
- Duplicate serialId detection
- Clean separation of concerns (domain → persistence → contracts → application → controller → routes)
- All packages built successfully

User can now proceed with manual testing of endpoints. Frontend and integrations are explicitly deferred as per user requirements.
