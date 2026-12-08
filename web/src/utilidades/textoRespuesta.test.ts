import { describe, expect, it } from "vitest";
import { analizarRespuesta, type Bloque, partirCifras } from "./textoRespuesta";

/** Quita las claves para comparar solo la forma del resultado. */
function forma(bloques: Bloque[]) {
  return bloques.map((b) => ({
    tipo: b.tipo,
    renglones: b.renglones.map((r) =>
      r.trozos.map((t) =>
        t.tipo === "texto"
          ? { tipo: t.tipo, texto: t.texto, negrita: t.negrita }
          : { tipo: t.tipo, fragmentoId: t.fragmentoId, marca: t.marca, negrita: t.negrita },
      ),
    ),
  }));
}

const texto = (t: string, negrita = false) => ({ tipo: "texto", texto: t, negrita });

describe("analizarRespuesta", () => {
  it("separa párrafos con renglones en blanco y conserva los saltos de línea dentro de uno", () => {
    const r = analizarRespuesta("Primera línea\r\nSegunda línea\r\n\r\n\r\nOtro párrafo");
    expect(forma(r)).toEqual([
      { tipo: "parrafo", renglones: [[texto("Primera línea")], [texto("Segunda línea")]] },
      { tipo: "parrafo", renglones: [[texto("Otro párrafo")]] },
    ]);
  });

  it("reconoce viñetas con guion y con asterisco, con negritas dentro", () => {
    const r = analizarRespuesta(
      "Según su contrato:\n- **Descuento:** 2% del flete\n* **Plazo:** 10 días\n\nFin.",
    );
    expect(forma(r)).toEqual([
      { tipo: "parrafo", renglones: [[texto("Según su contrato:")]] },
      {
        tipo: "lista",
        renglones: [
          [texto("Descuento:", true), texto(" 2% del flete")],
          [texto("Plazo:", true), texto(" 10 días")],
        ],
      },
      { tipo: "parrafo", renglones: [[texto("Fin.")]] },
    ]);
  });

  it("una negrita al inicio del renglón no es viñeta", () => {
    const r = analizarRespuesta("**Importante:** pagar hoy");
    expect(forma(r)).toEqual([
      { tipo: "parrafo", renglones: [[texto("Importante:", true), texto(" pagar hoy")]] },
    ]);
  });

  it("convierte la marca [F:21] en un trozo de cita, también dentro de una negrita", () => {
    const r = analizarRespuesta("El plazo es 45 días [F:21]. **Ver [F:22]**");
    expect(forma(r)).toEqual([
      {
        tipo: "parrafo",
        renglones: [
          [
            texto("El plazo es 45 días "),
            { tipo: "cita", fragmentoId: 21, marca: "[F:21]", negrita: false },
            texto(". "),
            texto("Ver ", true),
            { tipo: "cita", fragmentoId: 22, marca: "[F:22]", negrita: true },
          ],
        ],
      },
    ]);
  });

  it("deja literal un ** sin cerrar o con espacios junto a los asteriscos", () => {
    expect(forma(analizarRespuesta("Total **pendiente"))).toEqual([
      { tipo: "parrafo", renglones: [[texto("Total **pendiente")]] },
    ]);
    expect(forma(analizarRespuesta("a ** b ** c"))).toEqual([
      { tipo: "parrafo", renglones: [[texto("a ** b ** c")]] },
    ]);
  });

  it("un renglón de viñeta no se confunde con un guion de rango o un negativo", () => {
    expect(forma(analizarRespuesta("-5% de descuento"))).toEqual([
      { tipo: "parrafo", renglones: [[texto("-5% de descuento")]] },
    ]);
  });

  it("da claves únicas a bloques, renglones y trozos", () => {
    const r = analizarRespuesta("a [F:1] **b**\nc\n\n- d\n- e **f** [F:2]");
    const claves = r.flatMap((b) => [
      b.clave,
      ...b.renglones.flatMap((ren) => [ren.clave, ...ren.trozos.map((t) => t.clave)]),
    ]);
    expect(new Set(claves).size).toBe(claves.length);
  });

  it("un texto vacío o solo de espacios no produce bloques", () => {
    expect(analizarRespuesta("")).toEqual([]);
    expect(analizarRespuesta("  \n\n ")).toEqual([]);
  });
});

describe("partirCifras", () => {
  const cifras = (t: string) =>
    partirCifras(t)
      .filter((p) => p.cifra)
      .map((p) => p.texto);

  it("separa los importes en pesos y en otras monedas", () => {
    expect(cifras("Se le deben $608,648.00 en 4 facturas.")).toEqual(["$608,648.00"]);
    expect(cifras("2,784.00 USD equivalen a $51,370.37 MXN.")).toEqual([
      "2,784.00 USD",
      "$51,370.37 MXN",
    ]);
    expect(cifras("Presupuesto de $300,000.00, sobran $16,249.20")).toEqual([
      "$300,000.00",
      "$16,249.20",
    ]);
  });

  it("no marca porcentajes, conteos, folios ni cantidades sin moneda", () => {
    expect(cifras("1.5% mensual, 4 facturas, A-4410, 300 mil, 45 días")).toEqual([]);
    expect(cifras("año 2026 USD, folio A-4410 USD, $1,2345.00, 1.234,56 EUR")).toEqual([]);
  });

  it("conserva el signo menos de un importe negativo", () => {
    expect(cifras("Saldo a favor de −2,784.00 USD y −$1,160.00")).toEqual([
      "−2,784.00 USD",
      "−$1,160.00",
    ]);
  });

  it("conserva el texto completo al unir las partes", () => {
    const t = "A Aceros se le deben $608,648.00 en 4 facturas.";
    expect(
      partirCifras(t)
        .map((p) => p.texto)
        .join(""),
    ).toBe(t);
    expect(partirCifras("")).toEqual([]);
  });
});
