import { describe, expect, it } from "vitest";
import { etiquetaAlerta, insigniaFactura, nombreHerramienta } from "./etiquetas";

describe("etiquetaAlerta", () => {
  it("resume los códigos del backend real y del de ejemplo", () => {
    expect(etiquetaAlerta("LISTA_69B")).toBe("69-B");
    expect(etiquetaAlerta("PROVEEDOR_69B")).toBe("69-B");
    expect(etiquetaAlerta("POSIBLE_DUPLICADO")).toBe("Duplicado");
    expect(etiquetaAlerta("RFC_FORMATO_INVALIDO")).toBe("RFC");
    expect(etiquetaAlerta("RFC_INVALIDO")).toBe("RFC");
    expect(etiquetaAlerta("TOTAL_NO_CUADRA")).toBe("Totales");
    expect(etiquetaAlerta("MONEDA_EXTRANJERA")).toBe("Moneda");
  });

  it("un código desconocido no inventa etiqueta", () => {
    expect(etiquetaAlerta("ALGO_NUEVO")).toBeNull();
  });
});

describe("insigniaFactura", () => {
  const base = { estado_pago: "pendiente" as const, alertas_abiertas: 0, tiene_bloqueante: false };

  it("bloqueada en bermellón con el motivo de la alerta bloqueante", () => {
    const f = { ...base, alertas_abiertas: 1, tiene_bloqueante: true };
    expect(insigniaFactura(f, [{ codigo: "LISTA_69B", severidad: "bloqueante" }])).toEqual({
      nivel: "bloqueante",
      texto: "Bloqueada · 69-B",
    });
  });

  it("si la bloqueante y una alerta conviven, nombra la bloqueante", () => {
    const f = { ...base, alertas_abiertas: 2, tiene_bloqueante: true };
    const alertas = [
      { codigo: "RFC_INVALIDO", severidad: "alerta" as const },
      { codigo: "POSIBLE_DUPLICADO", severidad: "bloqueante" as const },
    ];
    expect(insigniaFactura(f, alertas).texto).toBe("Bloqueada · Duplicado");
  });

  it("alerta en ámbar con su motivo, o el conteo si hay varias", () => {
    const una = { ...base, alertas_abiertas: 1 };
    expect(insigniaFactura(una, [{ codigo: "RFC_INVALIDO", severidad: "alerta" }])).toEqual({
      nivel: "alerta",
      texto: "Alerta · RFC",
    });
    const dos = { ...base, alertas_abiertas: 2 };
    const alertas = [
      { codigo: "RFC_INVALIDO", severidad: "alerta" as const },
      { codigo: "TOTAL_NO_CUADRA", severidad: "alerta" as const },
    ];
    expect(insigniaFactura(dos, alertas).texto).toBe("2 alertas · RFC, Totales");
  });

  it("sin saber el código todavía, dice solo el nivel", () => {
    expect(insigniaFactura({ ...base, alertas_abiertas: 1, tiene_bloqueante: true }, [])).toEqual({
      nivel: "bloqueante",
      texto: "Bloqueada",
    });
    expect(insigniaFactura({ ...base, alertas_abiertas: 3 }, []).texto).toBe("3 alertas");
  });

  it("sin alertas, la insignia neutral dice el estado de pago", () => {
    expect(insigniaFactura(base, [])).toEqual({ nivel: "neutral", texto: "Pendiente" });
    expect(insigniaFactura({ ...base, estado_pago: "pagada" }, [])).toEqual({
      nivel: "neutral",
      texto: "Pagada",
    });
    expect(insigniaFactura({ ...base, estado_pago: "parcial" }, []).texto).toBe("Pago parcial");
  });
});

describe("nombreHerramienta", () => {
  it("da el nombre legible de las herramientas del asistente", () => {
    expect(nombreHerramienta("adeudo_por_proveedor")).toBe("Adeudo por proveedor");
    expect(nombreHerramienta("adeudo_proveedor")).toBe("Adeudo de un proveedor");
    expect(nombreHerramienta("proponer_pagos")).toBe("Propuesta de pagos");
    expect(nombreHerramienta("buscar_documentos")).toBe("Búsqueda en contratos y políticas");
  });

  it("una herramienta nueva se lee con espacios y mayúscula inicial", () => {
    expect(nombreHerramienta("flujo_de_caja")).toBe("Flujo de caja");
  });
});
