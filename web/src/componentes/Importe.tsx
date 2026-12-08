import type { Importe as TextoImporte } from "../api/tipos";
import { formatearImporte, recortarCeros } from "../utilidades/importes";

export function Importe({
  valor,
  moneda = "MXN",
  codigo = false,
  recortar = false,
  codigoAparte = false,
  className,
}: {
  valor: TextoImporte | null;
  moneda?: string;
  codigo?: boolean;
  /** Quita ceros sobrantes después de dos decimales ("184500.000000" → "$184,500.00"). */
  recortar?: boolean;
  /** En tablas: el código de una moneda extranjera va aparte, pequeño y en gris. */
  codigoAparte?: boolean;
  className?: string;
}) {
  if (valor === null) return <span className="secundario">No aplica</span>;
  const clase = className ? `importe ${className}` : "importe";
  const texto = recortar ? recortarCeros(valor) : valor;
  if (codigoAparte && moneda !== "MXN") {
    // formatearImporte deja el código al final ("2,784.00 USD"); se separa sin volver a formatear.
    const completo = formatearImporte(texto, moneda);
    const cifra = completo.endsWith(` ${moneda}`)
      ? completo.slice(0, -moneda.length - 1)
      : completo;
    return (
      <span className={clase}>
        {cifra} <span className="codigo-moneda">{moneda}</span>
      </span>
    );
  }
  return <span className={clase}>{formatearImporte(texto, moneda, { codigo })}</span>;
}

/**
 * Importe en su moneda y, si no es MXN, su equivalente en pesos con el tipo de cambio del
 * comprobante (criterio B5).
 */
export function ImporteConEquivalente({
  valor,
  valorMxn,
  moneda,
  tipoCambio,
  codigoAparte = false,
}: {
  valor: TextoImporte | null;
  valorMxn: TextoImporte | null;
  moneda: string;
  tipoCambio: string | null;
  codigoAparte?: boolean;
}) {
  if (moneda === "MXN") return <Importe valor={valor} />;
  return (
    <span>
      <Importe valor={valor} moneda={moneda} codigoAparte={codigoAparte} />
      <span className="secundario bloque">
        <Importe valor={valorMxn} codigo />
        {tipoCambio ? ` al TC ${tipoCambio}` : null}
      </span>
    </span>
  );
}
