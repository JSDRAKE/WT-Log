import { useState } from 'react'
import PropTypes from 'prop-types'

// Renders a manual screenshot. Until the real image is added under
// src/renderer/public/manual/, a dashed placeholder shows the
// expected file name so it is easy to fill in later.
function ManualFigure({ src, caption }) {
  const [failed, setFailed] = useState(false)
  if (failed) {
    return (
      <div className="manual-figure manual-figure-missing">
        <span className="manual-figure-file">{src}</span>
        <em>{caption}</em>
      </div>
    )
  }
  return (
    <figure className="manual-figure">
      <img src={src} alt={caption} onError={() => setFailed(true)} />
      <figcaption>{caption}</figcaption>
    </figure>
  )
}

ManualFigure.propTypes = {
  src: PropTypes.string.isRequired,
  caption: PropTypes.string.isRequired
}

function Kbd({ children }) {
  return <kbd>{children}</kbd>
}

Kbd.propTypes = { children: PropTypes.node.isRequired }

export function ManualModal({ onClose }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal manual-modal" onClick={(e) => e.stopPropagation()}>
        <div className="manual-modal-header">
          <h2>Manual de Usuario — WT Log</h2>
          <button className="modal-close" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>
        <div className="manual-content">
          <section className="manual-section">
            <h3>1. Introducción</h3>
            <p>
              WT Log es un <strong>Libro de Guardia</strong> para radioaficionados. Permite
              registrar contactos (QSOs) con fecha, banda, frecuencia, modo, indicativo, informes
              RST y grid locator, consultando automáticamente datos del otro extremo en servicios
              externos (QRZ.com y HAMQTH.com), subir los registros a su logbook en QRZ y exportar
              todo a formato ADIF.
            </p>
            <p>
              La aplicación admite <strong>varios perfiles</strong> (uno por indicativo de
              estación/operador), cada uno con su propia base de datos SQLite independiente.
            </p>
          </section>

          <section className="manual-section">
            <h3>2. Primeros pasos: crear un perfil</h3>
            <p>
              Si es la primera vez que abre la aplicación, aparece un asistente para crear el primer
              perfil. También puede hacerlo en cualquier momento desde{' '}
              <strong>Configuración → Base de datos</strong>.
            </p>
            <ol>
              <li>
                Abra <strong>Configuración</strong> (<Kbd>Ctrl</Kbd>+<Kbd>,</Kbd> o menú Archivo →
                Configuración).
              </li>
              <li>
                En el menú lateral, despliegue{' '}
                <strong>Información de Usuario → Base de datos</strong>.
              </li>
              <li>
                Escriba su indicativo, presione <strong>Crear</strong> y elija la carpeta donde se
                guardará el archivo <code>{'{CALLSIGN}.db'}</code>.
              </li>
              <li>
                Complete los datos de la estación en{' '}
                <strong>Información de Usuario → Estación</strong> (nombre de estación, operador,
                zonas CQ/ITU, grid locator, email).
              </li>
            </ol>
            <ManualFigure
              src="manual/01-base-de-datos.png"
              caption="Gestión de bases de datos por perfil"
            />
          </section>

          <section className="manual-section">
            <h3>3. La ventana principal</h3>
            <p>
              La pantalla principal tiene tres zonas: el <strong>encabezado</strong> con el reloj
              UTC, el <strong>formulario de QSO</strong> para cargar contactos y la{' '}
              <strong>tabla de contactos</strong>. Debajo del formulario, una barra muestra el
              perfil activo y el archivo de base de datos en uso.
            </p>
            <ManualFigure
              src="manual/02-ventana-principal.png"
              caption="Ventana principal con formulario y tabla"
            />
          </section>

          <section className="manual-section">
            <h3>4. Registrar un QSO</h3>
            <p>
              Complete el formulario y presione <strong>Agregar contacto</strong>:
            </p>
            <ul>
              <li>
                <strong>Fecha/Hora</strong>: fecha y hora del QSO en UTC (por defecto la actual).
              </li>
              <li>
                <strong>Banda y Frecuencia</strong>: seleccione la banda y ajuste la frecuencia en
                kHz.
              </li>
              <li>
                <strong>Modo</strong>: SSB, CW, FT8, etc.
              </li>
              <li>
                <strong>Indicativo</strong>: al escribirlo, tras una breve pausa la aplicación
                consulta QRZ.com y HAMQTH.com y autocompleta <strong>Nombre</strong> y{' '}
                <strong>Locator</strong> si están vacíos. Solo se completan campos vacíos: nunca
                pisa lo que escribió a mano.
              </li>
              <li>
                <strong>RST enviado / recibido</strong>: informes de legibilidad y señal (ej. 59,
                599).
              </li>
              <li>
                <strong>Notas</strong>: comentarios libres del QSO.
              </li>
            </ul>
            <p>
              El botón <strong>Limpiar</strong> borra solo indicativo, nombre, locator y notas,
              conservando fecha, banda, frecuencia, modo y RSTs para el siguiente contacto.
            </p>
            <ManualFigure
              src="manual/03-formulario-qso.png"
              caption="Formulario de registro de QSO"
            />
          </section>

          <section className="manual-section">
            <h3>5. Búsqueda automática de indicativos</h3>
            <p>
              La consulta se realiza en este orden:{' '}
              <strong>QRZ.com primero, HAMQTH.com como respaldo</strong>. Se activa automáticamente
              cuando el perfil tiene credenciales cargadas; no requiere configuración adicional.
            </p>
            <ul>
              <li>
                <strong>QRZ.com</strong>: usa la API XML oficial. Requiere usuario y contraseña de
                qrz.com. Las cuentas gratuitas no devuelven grid locator.
              </li>
              <li>
                <strong>HAMQTH.com</strong>: usa la API v2 (login con token). Devuelve nombre, nick,
                grid locator y zonas CQ/ITU.
              </li>
            </ul>
            <p>
              Si QRZ responde sin locator, HAMQTH puede completarlo. Los datos se toman del nombre
              de pila únicamente.
            </p>
            <ManualFigure
              src="manual/04-servicios-externos.png"
              caption="Proveedores externos con prueba de conexión"
            />
          </section>

          <section className="manual-section">
            <h3>6. La tabla de contactos</h3>
            <p>
              Muestra todos los QSOs del perfil activo ordenados del más reciente al más antiguo:
              fecha/hora, frecuencia, modo, indicativo, nombre, RST Tx/Rx, locator y un botón para{' '}
              <strong>eliminar</strong> el contacto.
            </p>
            <p>
              La tabla se actualiza sola cuando llegan contactos desde programas externos (WSJT-X,
              JTDX, N1MM, DXLog).
            </p>
          </section>

          <section className="manual-section">
            <h3>7. Configuración</h3>
            <p>
              Abra <strong>Configuración</strong> para ajustar el perfil activo. El menú lateral
              está agrupado en secciones desplegables:
            </p>
            <ul>
              <li>
                <strong>Información de Usuario → Estación</strong>: datos de la estación y del
                operador (nombre, dirección, zonas CQ/ITU, grid locator, email). El nombre de
                estación se usa automáticamente en el formulario de QSO.
              </li>
              <li>
                <strong>Información de Usuario → Base de datos</strong>: lista de bases por perfil,
                carpeta por defecto, creación de nuevas bases y eliminación.
              </li>
              <li>
                <strong>Servicios Externos → Proveedores Externos</strong>: usuario y contraseña de
                QRZ.com y HAMQTH.com, con botón <strong>Probar conexión</strong> que valida las
                credenciales reales.
              </li>
              <li>
                <strong>Servicios Externos → Base de Datos Externo</strong>: API Key del Logbook de
                QRZ y opciones de subida automática (ver sección 8).
              </li>
              <li>
                <strong>Configuración de Hardware → CAT (hamlib)</strong>: control de la radio por
                CAT mediante rigctld (ver sección 11).
              </li>
              <li>
                <strong>Integración de Software → Conexiones</strong>: envío UDP saliente de QSOs a
                Log4OM / N1MM / DXLog en formato N1MM o ADIF.
              </li>
              <li>
                <strong>Aplicaciones → WSJTX/JTDX</strong>: recepción UDP de WSJT-X/JTDX y de
                N1MM/DXLog (ver secciones 9 y 10).
              </li>
            </ul>
            <ManualFigure
              src="manual/05-configuracion.png"
              caption="Menú de configuración por secciones"
            />
          </section>

          <section className="manual-section">
            <h3>8. Subida automática a QRZ Logbook</h3>
            <p>
              WT Log puede subir cada QSO al <strong>logbook de QRZ.com</strong> en formato ADIF de
              forma automática.
            </p>
            <ol>
              <li>
                Obtenga su <strong>API Key</strong> en logbook.qrz.com → Logbook (requiere
                suscripción QRZ).
              </li>
              <li>
                En <strong>Configuración → Servicios Externos → Base de Datos Externo</strong>,
                pegue la API Key y presione <strong>Probar conexión</strong> para validarla.
              </li>
              <li>
                Active <strong>«Subir QSOs a QRZ automáticamente»</strong>.
              </li>
            </ol>
            <p>
              <strong>Cómo funciona el delay:</strong> al guardar un QSO se marca como pendiente y
              la subida ocurre recién <strong>60 segundos después</strong>. Si en ese lapso elimina
              o corrige el contacto, el cambio se respeta. La subida es silenciosa (sin indicadores
              visuales) y el estado queda registrado internamente por contacto.
            </p>
            <p>
              El botón <strong>«Subir QSOs pendientes a QRZ»</strong> en la misma sección fuerza la
              subida inmediata de todos los pendientes.
            </p>
          </section>

          <section className="manual-section">
            <h3>9. Integración con WSJT-X / JTDX</h3>
            <p>
              WT Log recibe automáticamente los QSOs registrados en <strong>WSJT-X</strong> o{' '}
              <strong>JTDX</strong> por UDP.
            </p>
            <h4>En WT Log</h4>
            <ol>
              <li>
                Vaya a <strong>Configuración → Aplicaciones → WSJTX/JTDX</strong>.
              </li>
              <li>
                Active <strong>«Recibir contactos por UDP»</strong> y configure el puerto (por
                defecto <code>2237</code>).
              </li>
            </ol>
            <h4>En WSJT-X / JTDX</h4>
            <ol>
              <li>
                Abra <code>File → Settings → Reporting</code>.
              </li>
              <li>
                En <strong>UDP Server</strong> ingrese <code>127.0.0.1:2237</code> (o la dirección
                multicast <code>239.255.0.0:2237</code> si varias aplicaciones lo escuchan).
              </li>
            </ol>
            <p>
              Cada vez que registre un QSO en WSJT-X/JTDX, aparecerá en WT Log con los datos del
              paquete y, si falta nombre o locator, se completan consultando QRZ/HAMQTH. El QSO se
              guarda en el perfil cuyo indicativo coincida con el «My call» del programa.
            </p>
            <ManualFigure
              src="manual/06-wsjtx-config.png"
              caption="Configuración UDP de WSJTX/JTDX"
            />
          </section>

          <section className="manual-section">
            <h3>10. Integración con N1MM / DXLog</h3>
            <p>
              WT Log también recibe contactos desde <strong>N1MM</strong> y <strong>DXLog</strong>,
              incluyendo <strong>altas, ediciones y borrados</strong>.
            </p>
            <h4>En WT Log</h4>
            <ol>
              <li>
                Vaya a <strong>Configuración → Aplicaciones → WSJTX/JTDX → N1MM/DXLog</strong>.
              </li>
              <li>
                Active <strong>«Recibir contactos por UDP»</strong> y configure el puerto (por
                defecto <code>12060</code>).
              </li>
            </ol>
            <h4>En N1MM</h4>
            <p>
              <code>Config → Config Ports → Broadcast Data → Contacts</code> → ingrese{' '}
              <code>127.0.0.1:12060</code>.
            </p>
            <h4>En DXLog</h4>
            <p>
              <code>Options → Broadcast</code>: active el envío de QSOs con formato N1MM («Use N1MM
              QSO Format») y configure el mismo puerto en la configuración de red.
            </p>
            <p>
              Los contactos se asocian por un identificador único (GUID) que WT Log guarda
              internamente, por lo que las ediciones y borras realizados en el programa externo se
              reflejan automáticamente en WT Log.
            </p>
          </section>

          <section className="manual-section">
            <h3>11. Control de CAT (hamlib / rigctld)</h3>
            <p>
              WT Log puede <strong>leer y comandar su radio por CAT</strong> usando{' '}
              <strong>rigctld</strong>, el demonio de control de radio del proyecto hamlib, a través
              de TCP en <code>127.0.0.1:4532</code>.
            </p>
            <h4>En WT Log</h4>
            <ol>
              <li>
                Vaya a <strong>Configuración → Configuración de Hardware → CAT (hamlib)</strong>.
              </li>
              <li>
                Active <strong>«Habilitar CAT (rigctld / hamlib)»</strong>.
              </li>
              <li>
                Elija el <strong>modelo de radio</strong> en el desplegable (incluye Icom, Yaesu,
                Kenwood, Elecraft y FlexRadio) o deje <strong>«Externo»</strong> si ya tiene un
                rigctld corriendo.
              </li>
              <li>
                Complete <strong>Dispositivo serie</strong> (el puerto CAT de la radio: aparece como{' '}
                <code>COMx</code> en Windows o <code>/dev/ttyUSBx</code> en Linux; el campo sugiere
                los puertos detectados) y <strong>Baudrate</strong> (típico <code>115200</code> en
                conexión USB CI-V).
              </li>
              <li>
                Opcionalmente active{' '}
                <strong>«Setear frecuencia y modo en la radio al guardar un QSO»</strong>.
              </li>
            </ol>
            <p>
              Si ya hay un rigctld escuchando en <code>127.0.0.1:4532</code> (por ejemplo el que
              levanta WSJT-X/JTDX), WT Log se conecta a él como <strong>cliente</strong> en lugar de
              abrir el puerto serie — varios programas comparten la misma radio sin conflicto. Si no
              hay ninguno, WT Log lanza el rigctld incluido en el paquete y lo cierra al salir.
            </p>
            <h4>Qué hace</h4>
            <ul>
              <li>
                <strong>Lee la radio</strong>: la frecuencia actual se vuelca automáticamente en el
                formulario (con su banda). El <strong>modo no se sincroniza</strong>: la radio solo
                reporta USB/LSB/CW, mientras los modos reales como FT8, RTTY o PSK31 los conocen los
                programas digitales y se eligen manualmente.
              </li>
              <li>
                <strong>Comanda la radio</strong>: al elegir una banda o presionar <Kbd>Enter</Kbd>{' '}
                en el campo frecuencia, WT Log mueve la radio a la frecuencia de la banda con el
                modo correspondiente (USB en bandas ≥10 MHz, LSB por debajo, para SSB y modos
                digitales).
              </li>
              <li>
                <strong>Set-on-save</strong>: si activó la opción, al guardar un QSO la radio salta
                a esa frecuencia y modo.
              </li>
            </ul>
            <h4>Compartir la radio con WSJT-X / JTDX</h4>
            <p>
              Para que todos los programas usen el mismo rigctld (y nadie más abra el puerto serie),
              en WSJT-X/JTDX elija <code>Rig → Hamlib NET rigctl</code> y servidor{' '}
              <code>127.0.0.1:4532</code>.
            </p>
          </section>

          <section className="manual-section">
            <h3>12. Exportar a ADIF</h3>
            <p>
              Desde el menú <strong>Archivo → Exportar ADIF</strong> (o <Kbd>Ctrl</Kbd>+
              <Kbd>Shift</Kbd>+<Kbd>E</Kbd>) se abre un modal con opciones:
            </p>
            <ul>
              <li>Perfil activo y cantidad de contactos.</li>
              <li>
                Filtro opcional por rango de fechas (<strong>Desde / Hasta</strong>); vacío exporta
                todo.
              </li>
            </ul>
            <p>
              Al confirmar, elija dónde guardar el archivo <code>.adi</code>.
            </p>
            <p>El archivo incluye:</p>
            <ul>
              <li>Encabezado de comentarios con versión y fecha de creación.</li>
              <li>Cabecera ADIF 3.1.4.</li>
              <li>
                Un registro por QSO: fecha/hora UTC, banda, frecuencia, modo, indicativo, RSTs,
                nombre, grid y notas.
              </li>
            </ul>
            <p>
              El nombre sugerido lleva fecha y hora: <code>LU9WT-2026-12-28-0831.adi</code>.
            </p>
            <p>Es compatible con importadores como QRZ Logbook, LoTW, Club Log, SwissLog, etc.</p>
            <ManualFigure src="manual/07-exportar-adif.png" caption="Modal de exportación ADIF" />
          </section>

          <section className="manual-section">
            <h3>13. Clima espacial y propagación</h3>
            <p>
              El menú <strong>Propagación</strong> ofrece:
            </p>
            <ul>
              <li>
                <strong>Datos Solares y Propagación</strong>: índice Kp, flujo solar y condiciones
                ionosféricas en tiempo real.
              </li>
              <li>
                <strong>Mapa de Propagación DR2W</strong>: mapa mundial con las zonas de cobertura
                estimadas por banda.
              </li>
            </ul>
          </section>

          <section className="manual-section">
            <h3>14. Menú nativo y atajos</h3>
            <table className="manual-table">
              <thead>
                <tr>
                  <th>Menú</th>
                  <th>Opción</th>
                  <th>Atajo</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Archivo</td>
                  <td>Crear Log / Cargar Log</td>
                  <td>
                    <Kbd>Ctrl</Kbd>+<Kbd>N</Kbd> / <Kbd>Ctrl</Kbd>+<Kbd>O</Kbd>
                  </td>
                </tr>
                <tr>
                  <td>Archivo</td>
                  <td>Exportar ADIF</td>
                  <td>
                    <Kbd>Ctrl</Kbd>+<Kbd>Shift</Kbd>+<Kbd>E</Kbd>
                  </td>
                </tr>
                <tr>
                  <td>Archivo</td>
                  <td>Configuración</td>
                  <td>
                    <Kbd>Ctrl</Kbd>+<Kbd>,</Kbd>
                  </td>
                </tr>
                <tr>
                  <td>Editar</td>
                  <td>Editar QSO / Borrar QSO / Buscar</td>
                  <td>
                    <Kbd>F2</Kbd> / <Kbd>Supr</Kbd> / <Kbd>Ctrl</Kbd>+<Kbd>F</Kbd>
                  </td>
                </tr>
                <tr>
                  <td>Propagación</td>
                  <td>Datos solares / Mapa DR2W</td>
                  <td>—</td>
                </tr>
                <tr>
                  <td>Ayuda</td>
                  <td>Manual / Actualización / Acerca de</td>
                  <td>—</td>
                </tr>
              </tbody>
            </table>
          </section>

          <section className="manual-section">
            <h3>15. Solución de problemas</h3>
            <dl className="manual-faq">
              <dt>El formulario está deshabilitado</dt>
              <dd>
                No hay perfil activo o el perfil no tiene base de datos. Cree el perfil en{' '}
                <strong>Configuración → Base de datos</strong>.
              </dd>
              <dt>No llegan contactos de WSJT-X</dt>
              <dd>
                Verifique que en WT Log esté activada la recepción UDP y que el puerto coincida con
                el <em>UDP Server</em> de WSJT-X (Settings → Reporting). El programa debe estar
                enviando a <code>127.0.0.1</code> o al grupo multicast.
              </dd>
              <dt>No se completan nombre/locator</dt>
              <dd>
                La búsqueda requiere credenciales válidas de QRZ.com o HAMQTH.com en el perfil
                activo. Use <strong>Probar conexión</strong> en Configuración → Proveedores
                Externos. Tenga en cuenta que QRZ gratuito no devuelve grid.
              </dd>
              <dt>Un QSO no se subió a QRZ</dt>
              <dd>
                La subida tiene 60 s de demora; si eliminó el contacto antes, no se sube. Revise la
                API Key en Base de Datos Externo y use «Subir pendientes» para forzar el reintento.
              </dd>
              <dt>La radio no responde al CAT</dt>
              <dd>
                Verifique en <strong>Configuración → CAT (hamlib)</strong> que el puerto serie sea
                el correcto (el campo sugiere los detectados), el baudrate (115200 típico en USB
                CI-V) y que el modelo del desplegable coincida con su equipo. Si usa WSJT-X/JTDX,
                configure ahí <code>Hamlib NET rigctl</code> en <code>127.0.0.1:4532</code> para
                compartir el mismo rigctld — dos programas no pueden abrir el mismo puerto serie a
                la vez.
              </dd>
              <dt>El QSO aparece duplicado</dt>
              <dd>
                WSJT-X puede emitir el mismo QSO más de una vez (unicast + multicast). WT Log
                deduplica por indicativo y tiempo; si aun así hay duplicados exactos, elimine el
                sobrante de la tabla.
              </dd>
            </dl>
          </section>

          <section className="manual-section">
            <h3>16. Acerca de</h3>
            <p>
              WT Log — Libro de Guardia para Radioaficionados. Versión <strong>1.0.1</strong>.
            </p>
            <p>
              Autor: <strong>JSDRAKE — LU9WT</strong> ·{' '}
              <a href="https://lu9wt.jsdrake.com.ar" target="_blank" rel="noreferrer">
                https://lu9wt.jsdrake.com.ar
              </a>
            </p>
            <p>Desarrollado con Electron y React. Licencia MIT.</p>
          </section>
        </div>
      </div>
    </div>
  )
}

ManualModal.propTypes = {
  onClose: PropTypes.func.isRequired
}
