import type { EstadoPago, SeveridadAlerta } from "../api/tipos";

/**
 * Motivo corto de una alerta para la insignia de la lista de facturas ("Bloqueada · 69-B"). Cubre
 * los códigos del backend (src/cotejo/cfdi/codigos.py) y los del backend de ejemplo.
 */
const MOTIVOS: [RegExp, string][] = [
  [/69B/, "69-B"],
  [/DUPLICADO/, "Duplicado"],
  [/^RFC_/, "RFC"],
  [/NO_CUADRA/, "Totales"],
  [/^MONEDA_/, "Moneda"],
  [/^FECHA_/, "Fecha"],
  [/^RECEPTOR_/, "Receptor"],
  [/^NOTA_|^DOCUMENTO_/, "Relación"],
  [/^PAGO_|^SALDO_|^PARCIALIDAD_/, "Pago"],
];

export function etiquetaAlerta(codigo: string): string | null {
  return MOTIVOS.find(([patron]) => patron.test(codigo))?.[1] ?? null;
}

export type NivelInsignia = "neutral" | "alerta" | "bloqueante";

const PAGO: Record<EstadoPago, string> = {
  pendiente: "Pendiente",
  parcial: "Pago parcial",
  pagada: "Pagada",
  no_aplica: "No aplica",
};

function motivos(alertas: { codigo: string }[]): string[] {
  const unicos = new Set<string>();
  for (const a of alertas) {
    const m = etiquetaAlerta(a.codigo);
    if (m) unicos.add(m);
  }
  return Array.from(unicos);
}

/**
 * La única insignia de una fila de facturas, en tres niveles: bermellón si algo impide pagarla,
 * ámbar si tiene alertas abiertas y neutral con el estado de pago si no hay nada que decidir.
 * `alertas` son las alertas abiertas de esa factura; si todavía no llegan, se dice solo el nivel.
 */
export function insigniaFactura(
  f: { estado_pago: EstadoPago; alertas_abiertas: number; tiene_bloqueante: boolean },
  alertas: { codigo: string; severidad: SeveridadAlerta }[],
): { nivel: NivelInsignia; texto: string } {
  if (f.tiene_bloqueante) {
    const [motivo] = motivos(alertas.filter((a) => a.severidad === "bloqueante"));
    return { nivel: "bloqueante", texto: motivo ? `Bloqueada · ${motivo}` : "Bloqueada" };
  }
  if (f.alertas_abiertas > 0) {
    const nivel = f.alertas_abiertas === 1 ? "Alerta" : `${f.alertas_abiertas} alertas`;
    const lista = motivos(alertas);
    return { nivel: "alerta", texto: lista.length > 0 ? `${nivel} · ${lista.join(", ")}` : nivel };
  }
  return { nivel: "neutral", texto: PAGO[f.estado_pago] };
}

/** Nombre legible de cada herramienta del asistente (src/cotejo/asistente/herramientas.py). */
const HERRAMIENTAS: Record<string, string> = {
  adeudo_por_proveedor: "Adeudo por proveedor",
  adeudo_proveedor: "Adeudo de un proveedor",
  buscar_proveedores: "Búsqueda de proveedores",
  listar_facturas: "Lista de facturas",
  vencimientos: "Vencimientos",
  totales_por_mes: "Totales por mes",
  antiguedad_saldos: "Antigüedad de saldos",
  detalle_factura: "Detalle de una factura",
  buscar_documentos: "Búsqueda en contratos y políticas",
  proponer_pagos: "Propuesta de pagos",
};

export function nombreHerramienta(nombre: string): string {
  const conocido = HERRAMIENTAS[nombre];
  if (conocido) return conocido;
  const legible = nombre.replace(/_/g, " ").trim();
  return legible.charAt(0).toUpperCase() + legible.slice(1);
}
