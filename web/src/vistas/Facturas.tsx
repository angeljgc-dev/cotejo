import { useId, useMemo } from "react";
import { Link, useSearchParams } from "react-router";
import { useAlertasAbiertas, useFacturas } from "../api/consultas";
import { useUsuario } from "../api/contexto";
import type { Alerta, FiltroEstadoFactura, FiltrosFacturas, OrdenFacturas } from "../api/tipos";
import { Cargando, EstadoError, EstadoVacio } from "../componentes/Estados";
import { ImporteConEquivalente } from "../componentes/Importe";
import { nombreFactura } from "../componentes/Insignias";
import { Paginacion } from "../componentes/Paginacion";
import { Vista } from "../componentes/Vista";
import { insigniaFactura } from "../utilidades/etiquetas";
import { formatearFecha, textoVencimiento } from "../utilidades/fechas";

const ESTADOS: { valor: FiltroEstadoFactura; texto: string }[] = [
  { valor: "todas", texto: "Todas" },
  { valor: "pendiente", texto: "Con saldo" },
  { valor: "vencida", texto: "Vencidas" },
  { valor: "por_vencer", texto: "Por vencer" },
  { valor: "pagada", texto: "Pagadas" },
];

const ORDENES: { valor: OrdenFacturas; texto: string }[] = [
  { valor: "vencimiento", texto: "Vencimiento" },
  { valor: "fecha", texto: "Emisión reciente" },
  { valor: "saldo", texto: "Saldo mayor" },
  { valor: "total", texto: "Total mayor" },
];

const POR_PAGINA = 25;

// Filtros rápidos sobre la tabla. Cada pestaña equivale a uno de los filtros de abajo, así la URL,
// las casillas y la pestaña activa siempre dicen lo mismo.
type ClavePestana = "todas" | "alertas" | "bloqueadas" | "vencidas";

const PESTANAS: {
  clave: ClavePestana;
  texto: string;
  params: Record<string, string>;
  filtro: Pick<FiltrosFacturas, "estado" | "con_alertas" | "severidad">;
}[] = [
  { clave: "todas", texto: "Todas", params: {}, filtro: { estado: "todas" } },
  {
    clave: "alertas",
    texto: "Con alertas",
    params: { con_alertas: "true" },
    filtro: { estado: "todas", con_alertas: true },
  },
  {
    clave: "bloqueadas",
    texto: "Bloqueadas",
    params: { severidad: "bloqueante" },
    filtro: { estado: "todas", severidad: "bloqueante" },
  },
  {
    clave: "vencidas",
    texto: "Vencidas",
    params: { estado: "vencida" },
    filtro: { estado: "vencida" },
  },
];

function pestanaActiva(f: FiltrosFacturas): ClavePestana | null {
  const estado = f.estado ?? "todas";
  const alertas = Boolean(f.con_alertas);
  const bloqueadas = f.severidad === "bloqueante";
  const otraSeveridad = f.severidad !== undefined && !bloqueadas;
  if (otraSeveridad) return null;
  if (estado === "todas" && alertas && !bloqueadas) return "alertas";
  if (estado === "todas" && bloqueadas && !alertas) return "bloqueadas";
  if (estado === "vencida" && !alertas && !bloqueadas) return "vencidas";
  if (estado === "todas" && !alertas && !bloqueadas) return "todas";
  return null;
}

function Pestana({
  pestana,
  base,
  activa,
  elegir,
}: {
  pestana: (typeof PESTANAS)[number];
  base: FiltrosFacturas;
  activa: boolean;
  elegir: () => void;
}) {
  // Solo se pide el total: una factura por página basta para contar con los mismos filtros.
  const conteo = useFacturas({ ...base, ...pestana.filtro, pagina: 1, por_pagina: 1 });
  return (
    <button
      type="button"
      className="pestana"
      data-pestana={pestana.clave}
      aria-pressed={activa}
      onClick={elegir}
    >
      {pestana.texto} <span className="pestana-conteo">{conteo.data ? conteo.data.total : ""}</span>
    </button>
  );
}

function Pestanas({
  filtros,
  elegir,
}: {
  filtros: FiltrosFacturas;
  elegir: (params: Record<string, string>) => void;
}) {
  const activa = pestanaActiva(filtros);
  const base: FiltrosFacturas = {
    texto: filtros.texto,
    moneda: filtros.moneda,
    proveedor_id: filtros.proveedor_id,
    orden: "vencimiento",
  };
  return (
    <fieldset className="pestanas">
      <legend className="solo-lectores">Ver facturas</legend>
      {PESTANAS.map((p) => (
        <Pestana
          key={p.clave}
          pestana={p}
          base={base}
          activa={activa === p.clave}
          elegir={() => elegir(p.params)}
        />
      ))}
    </fieldset>
  );
}

export function leerFiltros(params: URLSearchParams): FiltrosFacturas {
  const estado = params.get("estado") as FiltroEstadoFactura | null;
  const orden = params.get("orden") as OrdenFacturas | null;
  const severidad = params.get("severidad");
  const proveedor = Number(params.get("proveedor_id"));
  return {
    estado: estado && ESTADOS.some((e) => e.valor === estado) ? estado : "todas",
    orden: orden && ORDENES.some((o) => o.valor === orden) ? orden : "vencimiento",
    texto: params.get("texto") ?? undefined,
    moneda: params.get("moneda") ?? undefined,
    con_alertas: params.get("con_alertas") === "true" ? true : undefined,
    severidad: severidad === "bloqueante" || severidad === "alerta" ? severidad : undefined,
    proveedor_id: Number.isInteger(proveedor) && proveedor > 0 ? proveedor : undefined,
    pagina: Math.max(1, Number(params.get("pagina")) || 1),
    por_pagina: POR_PAGINA,
  };
}

export function Facturas() {
  const usuario = useUsuario();
  const [params, setParams] = useSearchParams();
  const filtros = leerFiltros(params);
  const consulta = useFacturas(filtros);
  const alertas = useAlertasAbiertas();
  const id = useId();

  const alertasPorFactura = useMemo(() => {
    const mapa = new Map<number, Alerta[]>();
    for (const a of alertas.data?.elementos ?? []) {
      if (a.factura_id === null) continue;
      mapa.set(a.factura_id, [...(mapa.get(a.factura_id) ?? []), a]);
    }
    return mapa;
  }, [alertas.data]);

  function elegirPestana(nuevos: Record<string, string>) {
    const siguientes = new URLSearchParams(params);
    for (const clave of ["estado", "con_alertas", "severidad", "pagina"]) siguientes.delete(clave);
    for (const [clave, valor] of Object.entries(nuevos)) siguientes.set(clave, valor);
    setParams(siguientes, { replace: true });
  }

  function cambiar(clave: string, valor: string | null) {
    const siguientes = new URLSearchParams(params);
    if (valor === null || valor === "") siguientes.delete(clave);
    else siguientes.set(clave, valor);
    if (clave !== "pagina") siguientes.delete("pagina");
    setParams(siguientes, { replace: true });
  }

  const hayFiltros =
    filtros.estado !== "todas" ||
    Boolean(
      filtros.texto ||
        filtros.moneda ||
        filtros.con_alertas ||
        filtros.severidad ||
        filtros.proveedor_id,
    );

  return (
    <Vista
      titulo="Facturas"
      descripcion="CFDI de ingreso recibidos, con su saldo, vencimiento y alertas."
      acciones={
        usuario.rol === "capturista" ? (
          <Link className="boton boton-primario" to="/facturas/cargar">
            Cargar CFDI
          </Link>
        ) : null
      }
    >
      <Pestanas filtros={filtros} elegir={elegirPestana} />
      <search>
        <form
          className="filtros"
          onSubmit={(e) => e.preventDefault()}
          aria-label="Filtros de facturas"
        >
          <label className="campo" htmlFor={`${id}-texto`}>
            Buscar
            <input
              id={`${id}-texto`}
              className="entrada"
              type="search"
              placeholder="Folio, RFC o proveedor"
              defaultValue={filtros.texto ?? ""}
              onChange={(e) => cambiar("texto", e.target.value.trim())}
            />
          </label>
          <label className="campo" htmlFor={`${id}-estado`}>
            Estado
            <select
              id={`${id}-estado`}
              className="selector"
              value={filtros.estado}
              onChange={(e) =>
                cambiar("estado", e.target.value === "todas" ? null : e.target.value)
              }
            >
              {ESTADOS.map((e) => (
                <option key={e.valor} value={e.valor}>
                  {e.texto}
                </option>
              ))}
            </select>
          </label>
          <label className="campo" htmlFor={`${id}-moneda`}>
            Moneda
            <select
              id={`${id}-moneda`}
              className="selector"
              value={filtros.moneda ?? ""}
              onChange={(e) => cambiar("moneda", e.target.value)}
            >
              <option value="">Todas</option>
              <option value="MXN">MXN</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
            </select>
          </label>
          <label className="campo" htmlFor={`${id}-orden`}>
            Ordenar por
            <select
              id={`${id}-orden`}
              className="selector"
              value={filtros.orden}
              onChange={(e) => cambiar("orden", e.target.value)}
            >
              {ORDENES.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.texto}
                </option>
              ))}
            </select>
          </label>
          <label className="casilla">
            <input
              type="checkbox"
              checked={filtros.con_alertas ?? false}
              onChange={(e) => cambiar("con_alertas", e.target.checked ? "true" : null)}
            />
            Solo con alertas abiertas
          </label>
          <label className="casilla">
            <input
              type="checkbox"
              checked={filtros.severidad === "bloqueante"}
              onChange={(e) => cambiar("severidad", e.target.checked ? "bloqueante" : null)}
            />
            Solo bloqueadas para pago
          </label>
        </form>
      </search>

      {consulta.isPending ? (
        <Cargando texto="Cargando facturas" />
      ) : consulta.isError ? (
        <EstadoError
          titulo="No pudimos cargar las facturas"
          error={consulta.error}
          reintentar={() => void consulta.refetch()}
        />
      ) : consulta.data.elementos.length === 0 ? (
        hayFiltros ? (
          <EstadoVacio
            titulo="Ninguna factura coincide con los filtros"
            accion={
              <button
                type="button"
                className="boton"
                onClick={() => setParams(new URLSearchParams())}
              >
                Quitar filtros
              </button>
            }
          >
            Prueba con otro estado o borra el texto de búsqueda.
          </EstadoVacio>
        ) : (
          <EstadoVacio
            titulo="Todavía no hay facturas"
            accion={
              usuario.rol === "capturista" ? (
                <Link className="boton boton-primario" to="/facturas/cargar">
                  Cargar CFDI
                </Link>
              ) : null
            }
          >
            {usuario.rol === "capturista"
              ? "Carga los XML de tus CFDI 4.0 y Cotejo los valida, calcula su vencimiento y su saldo."
              : "Cuando el capturista cargue los XML de los CFDI, aparecerán aquí con su saldo y vencimiento."}
          </EstadoVacio>
        )
      ) : (
        <div className="panel">
          <div className="tabla-contenedor">
            <table className="tabla tabla-apilable">
              <caption className="solo-lectores">Facturas</caption>
              <thead>
                <tr>
                  <th scope="col">Factura</th>
                  <th scope="col">Proveedor</th>
                  <th scope="col">Emisión</th>
                  <th scope="col">Vencimiento</th>
                  <th scope="col" className="num">
                    Total
                  </th>
                  <th scope="col" className="num">
                    Saldo
                  </th>
                  <th scope="col">Estado</th>
                </tr>
              </thead>
              <tbody>
                {consulta.data.elementos.map((f) => {
                  const insignia = insigniaFactura(f, alertasPorFactura.get(f.id) ?? []);
                  return (
                    <tr key={f.id} data-nivel={insignia.nivel}>
                      <td data-columna="Factura">
                        <Link to={`/facturas/${f.id}`}>{nombreFactura(f)}</Link>
                      </td>
                      <td data-columna="Proveedor">
                        {f.proveedor.nombre}
                        <span className="uuid bloque">{f.proveedor.rfc}</span>
                      </td>
                      <td data-columna="Emisión" className="sin-corte">
                        {formatearFecha(f.fecha_emision)}
                      </td>
                      <td data-columna="Vencimiento" className="sin-corte">
                        {f.vencimiento ? formatearFecha(f.vencimiento) : "Sin fecha"}
                        {f.estado_pago !== "pagada" ? (
                          <span
                            className={
                              (f.dias_vencido ?? 0) > 0 ? "bloque campo-error" : "bloque secundario"
                            }
                          >
                            {textoVencimiento(f.dias_vencido)}
                          </span>
                        ) : null}
                      </td>
                      <td data-columna="Total" className="num">
                        <ImporteConEquivalente
                          valor={f.total}
                          valorMxn={f.total_mxn}
                          moneda={f.moneda}
                          tipoCambio={f.tipo_cambio}
                          codigoAparte
                        />
                      </td>
                      <td data-columna="Saldo" className="num">
                        <ImporteConEquivalente
                          valor={f.saldo}
                          valorMxn={f.saldo_mxn}
                          moneda={f.moneda}
                          tipoCambio={f.tipo_cambio}
                          codigoAparte
                        />
                      </td>
                      <td data-columna="Estado">
                        <div className="estado-fila">
                          <span className={`insignia insignia-${insignia.nivel}`}>
                            {insignia.texto}
                          </span>
                          {insignia.nivel !== "neutral" && f.estado_pago === "parcial" ? (
                            <span className="secundario">Pago parcial</span>
                          ) : null}
                          {f.en_propuesta_pendiente !== null ? (
                            <Link
                              to={`/propuestas/${f.en_propuesta_pendiente}`}
                              className="secundario"
                            >
                              {`En propuesta ${f.en_propuesta_pendiente}`}
                            </Link>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Paginacion
            pagina={consulta.data.pagina}
            porPagina={consulta.data.por_pagina}
            total={consulta.data.total}
            singular="factura"
            sustantivo="facturas"
            cambiar={(p) => cambiar("pagina", String(p))}
          />
        </div>
      )}
    </Vista>
  );
}
