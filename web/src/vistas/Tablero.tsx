import { Link } from "react-router";
import { useTablero } from "../api/consultas";
import { useUsuario } from "../api/contexto";
import type { Tablero as DatosTablero, Rol } from "../api/tipos";
import { Cargando, EstadoError, EstadoVacio } from "../componentes/Estados";
import { Importe } from "../componentes/Importe";
import { Vista } from "../componentes/Vista";
import { formatearFecha } from "../utilidades/fechas";
import { formatearImporte, proporcionMilesimas, sumarImportes } from "../utilidades/importes";

const RUTA_GRUPO: Record<DatosTablero["antiguedad"][number]["grupo"], string> = {
  por_vencer: "/facturas?estado=por_vencer",
  "1_30": "/facturas?estado=vencida",
  "31_60": "/facturas?estado=vencida",
  "61_90": "/facturas?estado=vencida",
  mas_90: "/facturas?estado=vencida",
};

function plural(n: number, uno: string, varios: string) {
  return `${n} ${n === 1 ? uno : varios}`;
}

/** Cuatro cifras que responden "¿cuánto debo y qué urge?" antes de leer cualquier tabla. */
function CifrasClave({ t }: { t: DatosTablero }) {
  const vencidos = t.antiguedad.filter((g) => g.grupo !== "por_vencer");
  // Suma exacta de los grupos vencidos que ya calculó el backend; nunca pasa por punto flotante.
  const vencido = sumarImportes(vencidos.map((g) => g.saldo_mxn)) ?? "0.00";
  const facturasVencidas = vencidos.reduce((n, g) => n + g.facturas, 0);
  return (
    <section className="panel franja" aria-label="Cifras clave">
      <dl className="franja-cifras">
        <div className="franja-principal">
          <dt>Adeudo total</dt>
          <dd>
            <span className="cifra-grande">
              <Importe valor={t.adeudo_total_mxn} />
            </span>
            {t.adeudo_por_moneda.length > 1 ? (
              <ul className="franja-monedas">
                {t.adeudo_por_moneda.map((m) => (
                  <li key={m.moneda}>
                    {m.moneda === "MXN" ? (
                      <>
                        <Importe valor={m.saldo} /> en pesos
                      </>
                    ) : (
                      <>
                        <Importe valor={m.saldo} moneda={m.moneda} /> equivalen a{" "}
                        <Importe valor={m.saldo_mxn} codigo />
                      </>
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
          </dd>
        </div>
        <div>
          <dt>Vence en 7 días</dt>
          <dd>
            <Importe valor={t.vencen_7_dias.saldo_mxn} />
            <small>{plural(t.vencen_7_dias.facturas, "factura", "facturas")}</small>
            <small>
              {"En 30 días: "}
              <Importe valor={t.vencen_30_dias.saldo_mxn} />
              {`, ${plural(t.vencen_30_dias.facturas, "factura", "facturas")}`}
            </small>
          </dd>
        </div>
        <div data-tono={facturasVencidas > 0 ? "bermellon" : undefined}>
          <dt>Vencido</dt>
          <dd>
            <Importe valor={vencido} />
            <small>{plural(facturasVencidas, "factura", "facturas")}</small>
          </dd>
        </div>
        <div>
          <dt>Por aprobar</dt>
          <dd>
            {t.propuestas_pendientes}
            <small>
              {t.propuestas_pendientes === 1 ? "propuesta de pago" : "propuestas de pago"}
            </small>
          </dd>
        </div>
      </dl>
    </section>
  );
}

type Tono = "ambar" | "bermellon" | "jade";

interface Pendiente {
  clave: string;
  cantidad: number;
  titulo: string;
  vacio: string;
  detalle: string;
  verbo: string;
  ruta: string;
  tono: Tono;
}

/** Lo que pide una decisión, redactado para quien la toma según su rol. */
function pendientes(t: DatosTablero, rol: Rol): Pendiente[] {
  const aprobador = rol === "aprobador";
  const n = t.propuestas_pendientes;
  const alertas: Pendiente = {
    clave: "alertas",
    cantidad: t.facturas_con_alertas,
    titulo: t.facturas_con_alertas === 1 ? "factura con alertas" : "facturas con alertas",
    vacio: "Sin facturas con alertas abiertas",
    detalle: aprobador
      ? "Tú puedes resolverlas con una nota que queda en la bitácora."
      : "Revisa el motivo antes de proponer pagos.",
    verbo: aprobador ? "Resolver alertas" : "Revisar",
    ruta: "/facturas?con_alertas=true",
    tono: "ambar",
  };
  const bloqueadas: Pendiente = {
    clave: "bloqueadas",
    cantidad: t.facturas_bloqueadas,
    titulo:
      t.facturas_bloqueadas === 1 ? "factura bloqueada para pago" : "facturas bloqueadas para pago",
    vacio: "Ninguna factura bloqueada para pago",
    detalle: "No pueden entrar en una propuesta mientras sigan bloqueadas.",
    verbo: "Ver por qué",
    ruta: "/facturas?severidad=bloqueante",
    tono: "bermellon",
  };
  const propuestas: Pendiente = {
    clave: "propuestas",
    cantidad: n,
    titulo: aprobador
      ? n === 1
        ? "propuesta por aprobar"
        : "propuestas por aprobar"
      : n === 1
        ? "propuesta espera aprobación"
        : "propuestas esperan aprobación",
    vacio: "Ninguna propuesta por aprobar",
    detalle: aprobador
      ? "Esperan tu decisión; no apruebas las que tú propusiste."
      : "Tesorería decide si se pagan.",
    verbo: aprobador ? "Decidir" : n === 1 ? "Ver propuesta" : "Ver propuestas",
    ruta: "/propuestas?estado=pendiente",
    tono: "jade",
  };
  return aprobador ? [propuestas, alertas, bloqueadas] : [alertas, bloqueadas, propuestas];
}

function RequiereAtencion({ t }: { t: DatosTablero }) {
  const usuario = useUsuario();
  return (
    <section className="atencion" aria-labelledby="titulo-atencion">
      <h2 id="titulo-atencion">Requiere atención</h2>
      <ul className="tarjetas-atencion">
        {pendientes(t, usuario.rol).map((p) => (
          <li key={p.clave}>
            {p.cantidad > 0 ? (
              <Link className="tarjeta-atencion" data-tono={p.tono} to={p.ruta}>
                <span className="tarjeta-titulo">
                  <span className="tarjeta-cifra">{p.cantidad}</span> {p.titulo}
                </span>
                <span className="tarjeta-detalle">{p.detalle}</span>
                <span className="tarjeta-verbo">
                  {p.verbo}{" "}
                  <span className="tarjeta-flecha" aria-hidden="true">
                    →
                  </span>
                </span>
              </Link>
            ) : (
              <div className="tarjeta-atencion" data-tono="calma">
                <span className="tarjeta-titulo">{p.vacio}</span>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Antiguedad({ t }: { t: DatosTablero }) {
  return (
    <section className="panel" aria-labelledby="titulo-antiguedad">
      <div className="panel-titulo">
        <h2 id="titulo-antiguedad">Antigüedad de saldos</h2>
        <span className="secundario">Días vencidos al corte</span>
      </div>
      <div className="cinta" aria-hidden="true">
        {t.antiguedad.map((g) => {
          const milesimas = proporcionMilesimas(g.saldo_mxn, t.adeudo_total_mxn);
          if (milesimas === 0) return null;
          return (
            <span
              key={g.grupo}
              className="cinta-tramo"
              data-grupo={g.grupo}
              style={{ flexGrow: milesimas }}
              title={`${g.etiqueta}: ${formatearImporte(g.saldo_mxn)}`}
            />
          );
        })}
      </div>
      <div className="tabla-contenedor">
        <table className="tabla">
          <caption className="solo-lectores">Antigüedad de saldos en pesos</caption>
          <thead>
            <tr>
              <th scope="col">Grupo</th>
              <th scope="col" className="num">
                Facturas
              </th>
              <th scope="col" className="num">
                Saldo MXN
              </th>
            </tr>
          </thead>
          <tbody>
            {t.antiguedad.map((g) => (
              <tr key={g.grupo}>
                <th scope="row">
                  <span className="muestra" data-grupo={g.grupo} aria-hidden="true" />
                  {g.facturas > 0 ? <Link to={RUTA_GRUPO[g.grupo]}>{g.etiqueta}</Link> : g.etiqueta}
                </th>
                <td className="num">{g.facturas}</td>
                <td className="num">
                  <Importe valor={g.saldo_mxn} />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              <td className="num">{t.antiguedad.reduce((n, g) => n + g.facturas, 0)}</td>
              <td className="num">
                <Importe valor={t.adeudo_total_mxn} />
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

function PorProveedor({ t }: { t: DatosTablero }) {
  const mayor = t.por_proveedor[0]?.saldo_mxn ?? "0";
  return (
    <section className="panel" aria-labelledby="titulo-proveedores">
      <div className="panel-titulo">
        <h2 id="titulo-proveedores">Adeudo por proveedor</h2>
        <Link to="/proveedores">Ver todos</Link>
      </div>
      <table className="tabla">
        <caption className="solo-lectores">Proveedores con mayor adeudo</caption>
        <thead>
          <tr>
            <th scope="col">Proveedor</th>
            <th scope="col" className="num">
              Saldo MXN
            </th>
          </tr>
        </thead>
        <tbody>
          {t.por_proveedor.map((p) => (
            <tr key={p.proveedor.id}>
              <td>
                <Link to={`/proveedores/${p.proveedor.id}`}>{p.proveedor.nombre}</Link>
                <span className="secundario bloque">
                  {plural(p.facturas, "factura", "facturas")}
                </span>
                <div className="barra-proveedor" aria-hidden="true">
                  <span style={{ width: `${proporcionMilesimas(p.saldo_mxn, mayor) / 10}%` }} />
                </div>
              </td>
              <td className="num">
                <Importe valor={p.saldo_mxn} />
              </td>
            </tr>
          ))}
          {t.otros_proveedores.proveedores > 0 ? (
            <tr>
              <td>{`Otros ${plural(t.otros_proveedores.proveedores, "proveedor", "proveedores")}`}</td>
              <td className="num">
                <Importe valor={t.otros_proveedores.saldo_mxn} />
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </section>
  );
}

export function Tablero() {
  const consulta = useTablero();

  if (consulta.isPending) {
    return (
      <Vista titulo="Tablero">
        <Cargando texto="Calculando adeudos y vencimientos" />
      </Vista>
    );
  }
  if (consulta.isError) {
    return (
      <Vista titulo="Tablero">
        <EstadoError
          titulo="No pudimos calcular el tablero"
          error={consulta.error}
          reintentar={() => void consulta.refetch()}
        />
      </Vista>
    );
  }

  const t = consulta.data;
  const sinAdeudo = t.por_proveedor.length === 0 && t.antiguedad.every((g) => g.facturas === 0);

  return (
    <Vista titulo="Tablero" descripcion={`Saldos al ${formatearFecha(t.fecha_corte)}, en pesos.`}>
      {sinAdeudo ? (
        <EstadoVacio
          titulo="No hay saldos por pagar"
          accion={
            <Link className="boton boton-primario" to="/facturas/cargar">
              Cargar facturas CFDI
            </Link>
          }
        >
          Cuando cargues facturas con saldo pendiente, aquí verás cuánto debes, a quién y qué vence
          primero.
        </EstadoVacio>
      ) : (
        <>
          <CifrasClave t={t} />
          <RequiereAtencion t={t} />
          <Antiguedad t={t} />
          <PorProveedor t={t} />
        </>
      )}
    </Vista>
  );
}
