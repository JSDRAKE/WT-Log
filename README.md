# WT Log

**Libro de Guardia para Radioaficionados** — aplicación de escritorio para registrar y gestionar contactos de radio (QSOs).

- **Autor:** JSDRAKE — LU9WT
- **Sitio:** https://lu9wt.jsdrake.com.ar
- **Stack:** Electron · React · electron-vite · SQLite (`node:sqlite`) · pnpm

---

## Características

### Registro de QSOs

- Formulario completo: fecha/hora UTC, banda, frecuencia, modo, indicativo, nombre, RST enviados/recibidos, grid locator y notas.
- Estación propia autocompletada desde la configuración del perfil.
- Botón **Limpiar** que reinicia solo los campos editables (indicativo, nombre, locator, notas).
- Tabla de contactos con fecha/hora formateada, frecuencia, modo, indicativo, nombre, RSTs, locator y eliminación.
- Reloj UTC siempre visible en el encabezado.

### Perfiles y bases de datos

- **Multi-perfil**: cada operador tiene su propio perfil (indicativo + nombre) y su propia base de datos SQLite (`{CALLSIGN}.db`).
- Base global `wt-log.db` en `%APPDATA%\WT Log\` con el registro de perfiles y el perfil activo.
- Bases de estación en una carpeta configurable (`wt-log-db` por defecto), con validación de esquema y gestión (crear/eliminar) desde Configuración → Base de datos.
- Primer arranque guiado con modal de creación de perfil.
- Barra persistente que muestra el perfil activo y el archivo de base en uso.

### Búsqueda automática de indicativos

Al cargar un indicativo en el formulario (debounce de 900 ms) se consulta automáticamente:

1. **QRZ.com** — API XML oficial (nombre de pila desde `<fname>`, grid desde `<grid>`).
2. **HAMQTH.com** — API v2 con login Bearer y token cacheado (nombre, nick, grid locator, zonas CQ/ITU).

- Solo se completan campos vacíos; nunca pisa datos ingresados a mano.
- Los resultados se **combinan**: si QRZ no devuelve locator (cuentas gratuitas), HAMQTH puede completarlo.
- Botón **Probar conexión** en Configuración valida credenciales reales de cada servicio.

### Subida automática a QRZ Logbook

- Cada QSO puede subirse automáticamente al **logbook de QRZ.com** como registro ADIF.
- **Delay de 60 segundos**: el QSO se guarda primero y se marca `pending`; un scheduler en el proceso principal lo sube pasada la ventana, dando tiempo de corregir o borrar el contacto.
- El scheduler también procesa pendientes al reiniciar la app.
- Estado por contacto en la columna `ext_state` (JSON: `ok`, `logid`, `error`, `pending`).
- Subida masiva manual de pendientes desde Configuración → Base de Datos Externo.
- Totalmente silenciosa: sin badges ni avisos visuales (el control de estado se gestiona por otro lado).

### Integración UDP — WSJT-X / JTDX

- Listener UDP del protocolo binario **QDataStream** de WSJT-X/JTDX (magic `0xADBCCBDA`).
- Parsea mensajes **"QSO Logged" (tipo 5)**: fecha/hora, indicativo DX, grid, frecuencia, modo, RSTs, nombre y indicativo propio.
- Configuración por perfil: activar + puerto (default `2237`).
- Resolución de perfil por "My call" del paquete → perfil activo → primer perfil.
- Deduplicación por indicativo ±2 minutos + guardia anti-duplicados durante la búsqueda.

### Integración UDP — N1MM / DXLog

- Listener UDP del protocolo XML de N1MM; DXLog es compatible activando "Use N1MM QSO Format".
- Soporta los tres mensajes: `contactinfo` (alta), `contactreplace` (edición → `UPDATE` del contacto) y `contactdelete` (borrado).
- Cada QSO guarda el GUID del programa en `ext_state.n1mm.id` para matchear ediciones/borrados.
- Conversión de `txfreq`/`rxfreq` (unidades de 10 Hz → kHz), timestamps locales → UTC y bandas en MHz con delimitador localizado.
- Configuración por perfil: activar + puerto (default `12060`).

### Enriquecimiento de QSOs externos

Todo QSO recibido por UDP (WSJT-X/JTDX o N1MM/DXLog) pasa por la **búsqueda automática de indicativos** (QRZ → HAMQTH) antes de guardarse, completando nombre y grid locator que el programa externo no envió. Best-effort: si la búsqueda falla, el QSO se guarda igual.

### Exportación ADIF

- **Archivo → Exportar ADIF** (`Ctrl+Shift+E`) abre un modal con:
  - Filtro opcional por rango de fechas (Desde/Hasta).
  - Total de contactos del perfil activo.
- Genera archivo `.adi` con encabezado de comentarios (`WT Log by <CALL>`, URL fija, fecha de creación localizada) y cabecera ADIF 3.1.4.
- Nombre de archivo con timestamp local: `LU9WT-2026-12-28-0831.adi`.
- Escape correcto de caracteres especiales ADIF (`: ; ( ) '`).
- Compatible con QRZ Logbook, LotW, Club Log, etc.

### Clima espacial y propagación

- Panel de **clima espacial** (índice Kp, flujo solar, condiciones ionosféricas) desde services.spaceweather.live.
- **Mapa de propagación** DR2W con zonas de cobertura por banda.
- Propagación solar en el menú Propagación.

### Menú nativo

- **Archivo**: Crear Log, Cargar Log, Exportar ADIF, Configuración, Salir.
- **Editar**: Editar QSO, Borrar QSO, Buscar.
- **Propagación**: Datos solares, Mapa DR2W.
- **Ayuda**: Manual, Buscar actualización (electron-updater), Acerca de.

---

## Stack técnico

| Capa | Tecnología |
|---|---|
| Main | Electron 44, `node:sqlite` (SQLite nativo, sin dependencias nativas) |
| Renderer | React 19, Vite |
| Build | electron-vite + electron-builder |
| Empaquetado | pnpm |

### Arquitectura

```
src/
├── main/                  # Proceso principal (Node)
│   ├── index.js           # Ventana, IPC, listeners UDP, cola de subidas, export ADIF
│   ├── db.js              # SQLite: perfiles, bases por estación, contactos, settings
│   ├── services.js        # QRZ XML API, HAMQTH API v2, QRZ Logbook, serialización ADIF
│   ├── wsjtx.js           # Protocolo UDP binario WSJT-X/JTDX
│   ├── n1mm.js            # Protocolo UDP XML N1MM/DXLog
│   ├── spacewx.js         # Clima espacial (spaceweather.live)
│   └── menu.js            # Menú nativo de la aplicación
├── preload/
│   └── index.js           # contextBridge: api.* expuesta al renderer
└── renderer/              # React (UI en español)
    └── src/
        ├── App.jsx
        ├── components/    # ContactForm, ContactTable, SettingsModal, ExportModal, etc.
        ├── hooks/         # useContacts, useSettings
        └── styles/        # CSS modular por componente
```

### Bases de datos

- **Global** (`%APPDATA%\WT Log\wt-log.db`): tabla `settings` (incluye `active_operator`) y tabla `operators` (callsign, name, db_path).
- **Por perfil** (`{CALLSIGN}.db` en la carpeta elegida): tabla `contacts` (con columna `ext_state` JSON para estados de servicios externos) y tabla `settings` (configuración completa del perfil).
- Validación de bases por presencia de la columna `contacts.operator` (evita confundir DBs internas de Chromium).

---

## Instalación y desarrollo

### Requisitos

- Node.js 20+ y pnpm

### Instalación

```bash
pnpm install
```

### Desarrollo

```bash
pnpm dev
```

Compila main + preload + renderer y lanza Electron con HMR del renderer.

### Build

```bash
# Windows
pnpm build:win

# macOS
pnpm build:mac

# Linux
pnpm build:linux
```

### Lint y formato

```bash
pnpm lint      # ESLint
pnpm format    # Prettier
```

---

## Configuración por perfil

Todo se guarda en la base del perfil activo (**Configuración**):

| Sección | Contenido |
|---|---|
| **Estación** | Nombre de estación, operador, nombre, dirección, zonas CQ/ITU, grid locator, email |
| **Base de datos** | Gestión de perfiles y archivos `.db` por operador |
| **Proveedores Externos** | Credenciales QRZ.com y HAMQTH.com + Probar conexión |
| **Base de Datos Externo** | API Key de QRZ Logbook, checkbox de subida automática, subida masiva de pendientes |
| **Audio y Keyer / CAT / Conexiones** | Campos de hardware e integración (almacenamiento para funciones futuras) |
| **Aplicaciones → WSJTX/JTDX** | Recepción UDP de WSJT-X/JTDX (puerto, default 2237) |
| **Aplicaciones → Otros / N1MM** | Recepción UDP de N1MM/DXLog (puerto, default 12060) |

### Configuración en programas externos

**WSJT-X / JTDX:** `File → Settings → Reporting → UDP Server` → `127.0.0.1:2237` (o multicast `239.255.0.0:2237`).

**N1MM:** `Config → Config Ports → Broadcast Data → Contacts` → `127.0.0.1:12060`.

**DXLog:** `Options → Broadcast` → activar QSOs con formato N1MM + configurar puerto.

---

## Estructura de contactos

| Columna | Descripción |
|---|---|
| `datetime` | Fecha/hora del QSO (ISO UTC) |
| `frequency_khz` | Frecuencia en kHz |
| `mode` | Modo (SSB, CW, FT8…) |
| `callsign` | Indicativo del contacto |
| `name` | Nombre |
| `rst_sent` / `rst_rcvd` | Reportes RST |
| `locator` | Grid locator Maidenhead |
| `station` | Estación propia |
| `operator` | Indicativo del perfil dueño |
| `notes` | Notas/comentarios |
| `ext_state` | JSON por servicio externo (`qrz`, `n1mm`…) |

---

## Licencia

MIT — JSDRAKE (LU9WT)
