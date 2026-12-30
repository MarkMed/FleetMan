# GitHub Secrets Setup - FleetMan

Este documento describe cómo configurar los **GitHub Secrets** necesarios para el deployment automatizado a Azure Container Apps.

## 📌 Introducción

Los GitHub Secrets son variables de entorno seguras que se utilizan en el workflow de CI/CD (`.github/workflows/azure-container-deploy.yml`) para pasar configuraciones sensibles al contenedor en Azure.

**⚠️ IMPORTANTE:** Los secrets SOLO están disponibles durante la ejecución del workflow de GitHub Actions. NO están visibles en el código ni en los logs públicos.

---

## 🔑 Secrets Requeridos

### 1. AZURE_CREDENTIALS *(Ya configurado)*
**Propósito:** Credenciales para autenticación con Azure CLI

**Formato:** JSON con service principal
```json
{
  "clientId": "<GUID>",
  "clientSecret": "<SECRET>",
  "subscriptionId": "<GUID>",
  "tenantId": "<GUID>"
}
```

**Estado:** ✅ Ya configurado (usado en `azure/login@v2`)

---

### 2. MONGODB_URI
**Propósito:** Conexión a base de datos MongoDB en producción

**Formato:** Connection string de MongoDB
```
mongodb+srv://username:password@cluster.mongodb.net/fleetman?retryWrites=true&w=majority
```

**Ejemplo:**
```
mongodb+srv://fleetman-prod:xK92pLm4@cluster0.abc123.mongodb.net/fleetman-production?retryWrites=true&w=majority
```

**Valor recomendado (producción):**
- Usar MongoDB Atlas con cluster dedicado
- Habilitar autenticación y whitelist de IPs
- Database name: `fleetman-production`

---

### 3. JWT_SECRET
**Propósito:** Clave secreta para firmar y verificar tokens JWT

**Formato:** String alfanumérico de al menos 32 caracteres
```
fleetman-prod-secret-jwt-key-2026-azure-32chars-min-secure
```

**Generación recomendada:**
```bash
# Opción 1: Node.js crypto (más seguro)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Opción 2: OpenSSL
openssl rand -hex 32
```

**⚠️ NUNCA usar el mismo secret que desarrollo**

---

### 4. JWT_EXPIRES_IN
**Propósito:** Tiempo de expiración de tokens JWT

**Formato:** String con unidad de tiempo
```
24h
```

**Valores sugeridos:**
- Desarrollo: `24h` (1 día)
- Producción: `8h` o `12h` (balance entre seguridad y UX)

---

### 5. CORS_ORIGIN
**Propósito:** URL del frontend permitida para CORS

**Formato:** URL completa del frontend
```
https://fleetman.azurewebsites.net
```

**Ejemplo:**
```
https://fleetman-frontend.azurewebsites.net
```

**⚠️ IMPORTANTE:** Cambiar antes de producción - actualmente permite todas las fuentes (`app.use(cors())`)

---

### 6. CRON_MAINTENANCE_SCHEDULE
**Propósito:** Expresión cron para cronjob de mantenimiento (actualiza horas + verifica alarmas)

**Formato:** Cron expression (5 campos: minute hour day month weekday)
```
0 2 * * *
```

**Valores recomendados:**
- **Producción:** `0 2 * * *` (diario a las 2:00am - hora del servidor)
- **Staging:** `0 */6 * * *` (cada 6 horas)
- **Testing:** `*/30 * * * *` (cada 30 minutos)

**Ejemplos de expresiones cron:**
| Expresión | Descripción |
|-----------|-------------|
| `0 2 * * *` | Diario a las 2:00am |
| `0 */4 * * *` | Cada 4 horas |
| `0 1 * * 0` | Semanalmente los domingos a la 1:00am |
| `*/15 * * * *` | Cada 15 minutos (solo testing) |

**🌐 Consideración de Timezone:**
- El cronjob se ejecuta en la timezone del servidor (UTC por defecto en Azure)
- Para Uruguay (UTC-3), configurar `0 2 * * *` ejecutará a las 2:00am UTC = 11:00pm del día anterior en Uruguay
- **Ajustar hora según necesidad:** Si deseas ejecución a las 2:00am hora local Uruguay, usar `0 5 * * *` (2am + 3 horas = 5am UTC)

---

### 7. RATE_LIMIT_WINDOW_MS
**Propósito:** Ventana de tiempo para rate limiting (en milisegundos)

**Formato:** Número (milisegundos)
```
900000
```

**Valores recomendados:**
- Desarrollo: `900000` (15 minutos)
- Producción: `900000` (15 minutos) o `1800000` (30 minutos)

---

### 8. RATE_LIMIT_MAX_REQUESTS
**Propósito:** Máximo de requests permitidos por IP en la ventana de tiempo

**Formato:** Número
```
100
```

**Valores recomendados:**
- Desarrollo: `100` (permisivo para testing)
- Producción: `50` o `100` (balance entre seguridad y usabilidad)

---

## 🛠️ Cómo Configurar Secrets en GitHub

### Paso 1: Navegar a Settings
1. Ir al repositorio en GitHub
2. Click en **Settings** (tab superior)
3. En el sidebar izquierdo, click en **Secrets and variables** → **Actions**

### Paso 2: Agregar Nuevo Secret
1. Click en **New repository secret**
2. **Name:** Nombre del secret (ej: `MONGODB_URI`)
3. **Value:** Valor del secret (ej: `mongodb+srv://...`)
4. Click en **Add secret**

### Paso 3: Repetir para Todos los Secrets
Agregar cada uno de los secrets listados arriba (excepto `AZURE_CREDENTIALS` que ya existe).

### Paso 4: Verificar
- Los secrets aparecerán en la lista (el valor estará oculto)
- Puedes editar o eliminar secrets desde esta vista
- **⚠️ NO es posible ver el valor después de guardarlo** (solo reemplazarlo)

---

## 🔄 Cómo se Usan los Secrets

Los secrets se pasan al contenedor en Azure durante el deployment:

```yaml
# .github/workflows/azure-container-deploy.yml
- name: 🚀 Deploy to Azure Container Apps
  run: |
    az containerapp update \
      --name ${{ env.CONTAINER_APP_NAME }} \
      --resource-group ${{ env.RESOURCE_GROUP }} \
      --image ${{ env.REGISTRY_NAME }}.azurecr.io/${{ env.IMAGE_NAME }}:${{ github.sha }} \
      --set-env-vars \
        NODE_ENV=production \
        MONGODB_URI="${{ secrets.MONGODB_URI }}" \
        JWT_SECRET="${{ secrets.JWT_SECRET }}" \
        JWT_EXPIRES_IN="${{ secrets.JWT_EXPIRES_IN }}" \
        CORS_ORIGIN="${{ secrets.CORS_ORIGIN }}" \
        CRON_MAINTENANCE_SCHEDULE="${{ secrets.CRON_MAINTENANCE_SCHEDULE }}" \
        RATE_LIMIT_WINDOW_MS="${{ secrets.RATE_LIMIT_WINDOW_MS }}" \
        RATE_LIMIT_MAX_REQUESTS="${{ secrets.RATE_LIMIT_MAX_REQUESTS }}"
```

**Flujo:**
1. GitHub Actions lee secrets del repositorio
2. Secrets se pasan como argumentos al comando `az containerapp update`
3. Azure Container Apps configura las variables de entorno en el contenedor
4. La aplicación Node.js lee las variables con `process.env.VARIABLE_NAME`

---

## ✅ Checklist Pre-Deployment

Antes de hacer push a la rama `dev` (que triggerea el deployment):

- [ ] Todos los 8 secrets están configurados en GitHub
- [ ] `MONGODB_URI` apunta a cluster de producción (NO localhost)
- [ ] `JWT_SECRET` es diferente al de desarrollo (mínimo 32 caracteres)
- [ ] `JWT_EXPIRES_IN` está configurado según política de seguridad
- [ ] `CORS_ORIGIN` apunta a URL del frontend en producción
- [ ] `CRON_MAINTENANCE_SCHEDULE` está configurado para producción (`0 2 * * *`)
- [ ] `RATE_LIMIT_*` están configurados con valores de producción

---

## 🧪 Testing de Secrets

### Opción 1: Deployment Manual (workflow_dispatch)
1. Ir a **Actions** en GitHub
2. Seleccionar workflow "Deploy to Azure Container Apps"
3. Click en **Run workflow**
4. Verificar logs del deployment

### Opción 2: Push a rama dev
```bash
git checkout dev
git pull
# Hacer cambio menor (ej: actualizar README)
git add .
git commit -m "test: verify secrets configuration"
git push origin dev
```

### Verificar Secrets en Azure
```bash
# Opción 1: Ver variables de entorno del contenedor
az containerapp show \
  --name fleetman-backend \
  --resource-group rg-fleetman \
  --query properties.configuration.env

# Opción 2: Logs del contenedor
az containerapp logs show \
  --name fleetman-backend \
  --resource-group rg-fleetman \
  --tail 100
```

**⚠️ Los valores de secrets NO se muestran en logs por seguridad**

---

## 🔒 Mejores Prácticas de Seguridad

### 1. Rotación de Secrets
- Rotar `JWT_SECRET` cada 3-6 meses
- Rotar `MONGODB_URI` password cada 6 meses
- Documentar cambios en bitácora de seguridad

### 2. Principio de Mínimo Privilegio
- Usar service accounts dedicados para MongoDB (NO admin user)
- Otorgar solo permisos necesarios (read/write en DB específica)

### 3. Monitoreo
- Configurar alertas para intentos de autenticación fallidos
- Monitorear logs de Azure Container Apps regularmente
- Implementar logging de accesos a recursos sensibles

### 4. Backups
- Mantener copia encriptada de secrets en gestor de contraseñas (ej: 1Password, Bitwarden)
- Documentar procedimiento de recuperación de secrets

### 5. Segregación de Ambientes
- **NUNCA** usar mismos secrets entre dev/staging/prod
- Mantener MongoDB clusters separados por ambiente
- Usar diferentes Azure resource groups por ambiente

---

## 📚 Referencias

- [GitHub Actions Secrets Documentation](https://docs.github.com/en/actions/security-guides/encrypted-secrets)
- [Azure Container Apps Environment Variables](https://learn.microsoft.com/en-us/azure/container-apps/environment-variables)
- [Cron Expression Format](https://crontab.guru/)
- [MongoDB Atlas Security Best Practices](https://www.mongodb.com/docs/atlas/security/)

---

## 🆘 Troubleshooting

### Problema: Deployment falla con "secret not found"
**Causa:** Secret no está configurado en GitHub
**Solución:** Verificar que todos los secrets estén en **Settings → Secrets and variables → Actions**

### Problema: Aplicación no lee variables de entorno
**Causa:** Formato incorrecto en `--set-env-vars`
**Solución:** Verificar que cada variable esté en formato `KEY="value"` con comillas

### Problema: Cronjob no se ejecuta en producción
**Causa:** `CRON_MAINTENANCE_SCHEDULE` no está configurado o tiene formato inválido
**Solución:** 
1. Verificar secret en GitHub
2. Ver logs del contenedor: `az containerapp logs show --name fleetman-backend --resource-group rg-fleetman`
3. Buscar mensaje: "Starting maintenance cron scheduler" con el schedule configurado

### Problema: MongoDB connection error en producción
**Causa:** `MONGODB_URI` incorrecto o IP de Azure no whitelisted en MongoDB Atlas
**Solución:**
1. Verificar connection string en MongoDB Atlas
2. Agregar IP de Azure Container Apps a Network Access en MongoDB Atlas (o usar `0.0.0.0/0` para permitir todas)

---

**Última actualización:** Sprint #11 - Maintenance Alarms Implementation  
**Mantenido por:** FleetMan Development Team
