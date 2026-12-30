Perfecto, me encanta que lo hayas cazado tan rápido 😄
Te dejo el reporte armado para que se lo puedas pasar directo a la otra IA.

---

# Reporte de incidente – FleetMan Backend en Docker (puertos y variables de entorno)

## 1. Contexto general

* Proyecto: **FleetMan** (monorepo TypeScript).
* Estructura:

  * `./apps/frontend` → frontend React.
  * `./apps/backend` → API REST con Express.
  * `./packages` → módulos compartidos (models, contracts, repos, etc).
* Base de datos: **MongoDB local**, accedida desde el contenedor vía `MONGODB_URI`.

El backend se dockeriza y se levanta con:

```bash
docker build -t fleetman-backend:test .

docker run -p 3001:80 \
  -e MONGODB_URI="mongodb://host.docker.internal:27017/fleetman" \
  -e NODE_ENV="production" \
  -e CORS_ORIGIN="*" \
  -e JWT_SECRET="fleetman-super-secret-jwt-key-for-development-change-in-production-32-chars-minimum" \
  -e JWT_EXPIRES_IN="24h" \
  -e RATE_LIMIT_WINDOW_MS="900000" \
  -e RATE_LIMIT_MAX_REQUESTS="100" \
  fleetman-backend:test
```

El contenedor levantaba “bien”, pero al hacer peticiones a `/health` desde el host, el navegador y Postman devolvían errores de conexión.

---

## 2. Código relevante

### 2.1. `main.ts` (backend)

```ts
const app = express();
const PORT = process.env.PORT || 3001;

// ... middlewares, rutas, etc.

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || 'development',
  });
});

(async () => {
  try {
    await connectDatabase();

    app.listen(PORT, () => {
      console.log(`🚀 FleetMan Backend running on port ${PORT}`);
      console.log(`🌐 API available at http://localhost:${PORT}/api`);
      console.log(`❤️  Health check at http://localhost:${PORT}/health`);
      console.log(`📚 Swagger docs at http://localhost:${PORT}/api-docs`);
      console.log(`📝 Environment: ${process.env.NODE_ENV || 'development'}`);
    });
  } catch (error) {
    console.error("Error al inicializar la aplicación:", error);
    process.exit(1);
  }
})();
```

### 2.2. `Dockerfile` (parte relevante)

```dockerfile
FROM node:20-alpine AS production

# ... instalación de pnpm, dumb-init, usuario, etc.

WORKDIR /app

# Copia de dist y package.json del backend y packages
COPY --from=builder --chown=nodejs:nodejs /app/apps/backend/dist ./apps/backend/dist
COPY --from=builder --chown=nodejs:nodejs /app/apps/backend/package.json ./apps/backend/package.json

RUN pnpm install --frozen-lockfile

USER nodejs

ENV NODE_ENV=development
ENV PORT=80

EXPOSE 80

WORKDIR /app/apps/backend

ENTRYPOINT ["dumb-init", "--"]
CMD ["pnpm", "start"]  # (en runtime real se ajustará a node dist/main.js más adelante)
```

Punto clave: el `Dockerfile` define:

```dockerfile
ENV PORT=80
EXPOSE 80
```

Es decir, **dentro del contenedor** la aplicación está pensada para escuchar en el puerto `80`.

---

## 3. Síntoma observado

* El backend logueaba dentro del contenedor:

  ```text
  🚀 FleetMan Backend running on port 80
  🌐 API available at http://localhost:80/api
  ❤️  Health check at http://localhost:80/health
  ```

* Desde el host se probaba con:

  * `http://localhost/health`
  * `http://localhost:80/health`

* Resultado: error de “no se pudo establecer conexión” en navegador y Postman.

En un momento anterior también se llegó a usar un mapeo tipo `-p 3001:3001` mientras la app interna seguía escuchando en el `PORT=80`, lo que agravó la confusión.

---

## 4. Causa raíz

### 4.1. Confusión host vs container port

El comando:

```bash
docker run -p 3001:80 ...
```

se interpreta como:

```text
-p HOST_PORT:CONTAINER_PORT
```

Es decir:

```text
host:3001  →  container:80
```

Dentro del contenedor:

* `process.env.PORT === "80"` (por `ENV PORT=80` en el Dockerfile).
* Express escucha en `PORT=80`.
* Los logs (`http://localhost:80/...`) se refieren a “localhost **del contenedor**”, no del host.

Desde el host:

* El puerto que realmente expone Docker hacia afuera es el **3001**, no el 80.
* La URL correcta desde el host es:
  `http://localhost:3001/health`

Cuando se probaba `http://localhost/health` o `http://localhost:80/health`, el request iba al **puerto 80 del host**, donde *no había ningún servicio escuchando*, ya que el backend está dentro del contenedor y mapeado al host 3001.

### 4.2. Casos aún más confusos

En configuraciones previas se usó algo tipo:

```bash
docker run -p 3001:3001 ...
```

manteniendo `ENV PORT=80`.

Esto producía:

* Express escuchando en `container:80`.
* Docker reenviando `host:3001` → `container:3001`.
* Resultado: en `container:3001` no había nada escuchando → errores tipo `socket hang up`, `ECONNREFUSED`, etc.

---

## 5. Variables de entorno y prioridad real de `PORT`

En el código:

```ts
const PORT = process.env.PORT || 3001;
```

El valor real de `PORT` adentro del contenedor se determina así:

1. Si `PORT` viene de **`docker run -e PORT=...`**, se usa ese valor.
2. Si no, se usa el valor de `ENV PORT=...` definido en el Dockerfile.
3. Si no hay ninguno, se usa el default `3001`.

Importante:

* La opción `-p HOST:CONTAINER` **no** cambia `process.env.PORT`.
  Sólo define el mapeo de red entre host y contenedor.

Ejemplos:

| Configuración                               | `process.env.PORT` | App escucha en  | Mapeo Docker          | URL válida desde host            |
| ------------------------------------------- | ------------------ | --------------- | --------------------- | -------------------------------- |
| `ENV PORT=80` + `docker run -p 3001:80`     | `"80"`             | contenedor:80   | host:3001 → cont:80   | `http://localhost:3001/health` ✅ |
| `ENV PORT=80` + `docker run -p 3001:3001`   | `"80"`             | contenedor:80   | host:3001 → cont:3001 | nada escucha en cont:3001 ❌      |
| `ENV PORT=80` + `-e PORT=5555 -p 3001:80`   | `"5555"`           | contenedor:5555 | host:3001 → cont:80   | nada escucha en cont:80 ❌        |
| `ENV PORT=80` + `-e PORT=5555 -p 3001:5555` | `"5555"`           | contenedor:5555 | host:3001 → cont:5555 | `http://localhost:3001/health` ✅ |

Regla de oro:

> El puerto donde Express escucha = `PORT` (env) dentro del contenedor.
> El segundo número de `-p HOST:CONTAINER` debe ser ese mismo `PORT`.
> El primer número es el puerto que se usa desde el host (navegador / Postman).

---

## 6. Fix aplicado y estado actual

* Se entendió correctamente la diferencia:

  * **Puerto interno del contenedor** (donde escucha Express).
  * **Puerto expuesto en el host** (donde escucha Docker).

* Se mantuvo `ENV PORT=80` en el Dockerfile.

* Se confirmó que el comando correcto para pruebas locales es:

  ```bash
  docker run -p 3001:80 ...
  ```

* Desde el host se usa ahora:

  * `http://localhost:3001/health`
  * `http://localhost:3001/api/...`

Resultados:

* `/health` responde correctamente con `status: ok`.
* El frontend puede comunicarse con el backend vía `http://localhost:3001`.
* Toda la funcionalidad (login, registros, etc.) funciona correctamente contra MongoDB local desde el contenedor.

---

## 7. Recomendaciones y buenas prácticas (de cara a Azure / ACR)

1. **Elegir un puerto interno fijo para el backend**

   * Ejemplo: siempre `PORT=80` dentro del contenedor.
   * Eso simplifica el Dockerfile y la configuración en Azure.

2. **Mapear puertos conscientemente**

   * Entender que en local se puede usar `-p 3001:80`, `-p 8080:80`, etc.
   * En un entorno gestionado (Azure App Service / Container Apps), muchas veces el puerto expuesto es 80/443 por defecto y vos solo configurás la env `PORT` que la app usará internamente.

3. **Evitar que los logs confundan**

   * Las URLs logueadas tipo `http://localhost:${PORT}/...` se refieren al espacio interno del contenedor.
   * Se puede complementar con documentación o variables adicionales (ej. `EXTERNAL_PORT` o `PUBLIC_BASE_URL`) cuando la app vaya a correrse en entornos donde el host-port no sea el mismo.

4. **Mantener una única fuente de verdad para `PORT`**

   * O se define en Dockerfile (`ENV PORT=...`)
   * O se define siempre en el entorno de despliegue (`-e PORT=...` o configuración de Azure).
   * Mezclar ambas sin una convención clara aumenta el riesgo de desalineaciones.

---

Con este reporte, la otra IA ya debería tener un mapa claro de:

* Cómo está estructurado el backend.
* Qué configuración de puertos se está usando.
* Cuál fue el problema original.
* Cómo se solucionó y qué conviene tener en cuenta para futuros despliegues (incluyendo Azure + ACR).
