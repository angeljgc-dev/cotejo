import type { Importe } from "../api/tipos";

// Los importes llegan como texto decimal exacto. Ninguna función convierte dinero a número de punto
// flotante: el formato solo reordena dígitos y la suma o resta usa enteros exactos (BigInt) sobre
// la escala decimal más larga, así que nunca redondea.

const DECIMAL = /^(-?)(\d+)(?:\.(\d+))?$/;
const MENOS = "−";

interface Partes {
  negativo: boolean;
  entero: string;
  fraccion: string;
}

function partir(texto: string): Partes | null {
  const m = DECIMAL.exec(texto.trim());
  if (!m) return null;
  const entero = (m[2] ?? "0").replace(/^0+(?=\d)/, "");
  const fraccion = (m[3] ?? "").padEnd(2, "0");
  const esCero = /^0+$/.test(entero) && /^0*$/.test(fraccion);
  return { negativo: m[1] === "-" && !esCero, entero, fraccion };
}

function agruparMiles(entero: string): string {
  return entero.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export interface OpcionesFormato {
  /** Agrega el código de moneda también para MXN ("$1,160.00 MXN"). */
  codigo?: boolean;
}

/**
 * Formatea un importe para mostrarlo. MXN usa el signo de pesos; otras monedas, su código ISO al
 * final. Conserva todos los decimales recibidos (mínimo dos). Si el texto no es un decimal válido
 * se devuelve tal cual, para no esconder un dato inesperado.
 */
export function formatearImporte(
  texto: Importe,
  moneda = "MXN",
  opciones: OpcionesFormato = {},
): string {
  const p = partir(texto);
  if (!p) return texto;
  const cifra = `${agruparMiles(p.entero)}.${p.fraccion}`;
  const signo = p.negativo ? MENOS : "";
  if (moneda === "MXN") {
    return `${signo}$${cifra}${opciones.codigo ? " MXN" : ""}`;
  }
  return `${signo}${cifra} ${moneda}`;
}

function aCentavos(texto: string): bigint | null {
  const p = partir(texto);
  if (!p) return null;
  const centavos = BigInt(`${p.entero}${p.fraccion.slice(0, 2)}`);
  return p.negativo ? -centavos : centavos;
}

/**
 * Proporción de `parte` sobre `total` en milésimas enteras (0 a 1000), calculada con enteros
 * exactos. Sirve solo para dibujar el ancho de una barra.
 */
export function proporcionMilesimas(parte: Importe, total: Importe): number {
  const a = aCentavos(parte);
  const b = aCentavos(total);
  if (a === null || b === null || b <= 0n || a <= 0n) return 0;
  const milesimas = (a * 1000n) / b;
  return milesimas > 1000n ? 1000 : Number(milesimas);
}

/**
 * Convierte lo que una persona escribe en un campo de pesos ("150,000", "$2,500.5") al texto
 * decimal que espera la API ("150000.00"). Devuelve null si no es un importe positivo con a lo
 * más dos decimales.
 */
export function normalizarImporteCapturado(entrada: string): Importe | null {
  const limpio = entrada.trim().replace(/^\$/, "").replace(/,/g, "").trim();
  const m = /^(\d{1,13})(?:\.(\d{1,2}))?$/.exec(limpio);
  if (!m) return null;
  const entero = (m[1] ?? "0").replace(/^0+(?=\d)/, "");
  const fraccion = (m[2] ?? "").padEnd(2, "0");
  if (/^0+$/.test(entero) && /^0+$/.test(fraccion)) return null;
  return `${entero}.${fraccion}`;
}

/**
 * Quita los ceros sobrantes a la derecha sin bajar de dos decimales y sin redondear:
 * "184500.000000" → "184500.00", "1.250000" → "1.25", "0.123456" se queda igual. Es solo para
 * mostrar (el SAT manda cantidades y valores unitarios con seis decimales). Un texto que no es
 * decimal se devuelve tal cual.
 */
export function recortarCeros(texto: string): string {
  const p = partir(texto);
  if (!p) return texto;
  const fraccion = p.fraccion.replace(/0+$/, "").padEnd(2, "0");
  return `${p.negativo ? "-" : ""}${p.entero}.${fraccion}`;
}

interface Escalado {
  valor: bigint;
  escala: number;
}

function escalar(texto: string): Escalado | null {
  const p = partir(texto);
  if (!p) return null;
  const digitos = BigInt(`${p.entero}${p.fraccion}`);
  return { valor: p.negativo ? -digitos : digitos, escala: p.fraccion.length };
}

function aTexto(valor: bigint, escala: number): string {
  const negativo = valor < 0n;
  const digitos = (negativo ? -valor : valor).toString().padStart(escala + 1, "0");
  const entero = digitos.slice(0, digitos.length - escala);
  const fraccion = digitos.slice(digitos.length - escala);
  return `${negativo ? "-" : ""}${entero}.${fraccion}`;
}

/** Suma exacta de importes en texto; null si alguno no es decimal. La lista vacía suma "0.00". */
export function sumarImportes(textos: Importe[]): Importe | null {
  const escalados = textos.map(escalar);
  if (escalados.some((e) => e === null)) return null;
  const validos = escalados as Escalado[];
  const escala = Math.max(2, ...validos.map((e) => e.escala));
  const total = validos.reduce((suma, e) => suma + e.valor * 10n ** BigInt(escala - e.escala), 0n);
  return aTexto(total, escala);
}

/** Resta exacta `a - b`; null si alguno no es decimal. */
export function restarImportes(a: Importe, b: Importe): Importe | null {
  const sustraendo = escalar(b);
  const minuendo = escalar(a);
  if (!sustraendo || !minuendo) return null;
  const escala = Math.max(minuendo.escala, sustraendo.escala);
  const diferencia =
    minuendo.valor * 10n ** BigInt(escala - minuendo.escala) -
    sustraendo.valor * 10n ** BigInt(escala - sustraendo.escala);
  return aTexto(diferencia, escala);
}
