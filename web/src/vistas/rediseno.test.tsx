import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { montar } from "../pruebas/utilidades";

// Criterios del rediseño de la fase 2: pestañas e insignias en facturas, tablero con tarjetas
// por rol, detalle de propuesta con barra de decisión, asistente legible y conceptos sin ceros.

function filaDe(tabla: HTMLElement, folio: string): HTMLElement {
  const fila = within(tabla).getByRole("link", { name: folio }).closest("tr");
  if (!(fila instanceof HTMLElement)) throw new Error(`No hay fila para ${folio}`);
  return fila;
}

async function tablaFacturas() {
  await screen.findAllByText("A-4410");
  return screen.getByRole("table", { name: "Facturas" });
}

describe("facturas: pestañas con conteo (criterio 2)", () => {
  it("muestra cuatro pestañas con su conteo y Todas activa", async () => {
    montar("/facturas");
    const grupo = await screen.findByRole("group", { name: "Ver facturas" });
    const pestana = (nombre: RegExp) => within(grupo).getByRole("button", { name: nombre });
    await waitFor(() => expect(pestana(/^Todas/)).toHaveTextContent("Todas 16"));
    await waitFor(() => expect(pestana(/^Con alertas/)).toHaveTextContent("Con alertas 4"));
    await waitFor(() => expect(pestana(/^Bloqueadas/)).toHaveTextContent("Bloqueadas 2"));
    await waitFor(() => expect(pestana(/^Vencidas/)).toHaveTextContent("Vencidas 5"));
    expect(pestana(/^Todas/)).toHaveAttribute("aria-pressed", "true");
    expect(pestana(/^Bloqueadas/)).toHaveAttribute("aria-pressed", "false");
  });

  it("Bloqueadas filtra igual que la casilla de bloqueadas y la marca", async () => {
    const { usuario } = montar("/facturas");
    await tablaFacturas();
    await usuario.click(screen.getByRole("button", { name: /^Bloqueadas/ }));
    await waitFor(() => expect(screen.queryByText("A-4410")).not.toBeInTheDocument());
    const tabla = screen.getByRole("table", { name: "Facturas" });
    expect(within(tabla).getAllByRole("link", { name: /^[A-Z]+-\d/ })).toHaveLength(2);
    expect(screen.getByRole("checkbox", { name: "Solo bloqueadas para pago" })).toBeChecked();
    expect(screen.getByRole("button", { name: /^Bloqueadas/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("Vencidas usa el filtro de estado vencida", async () => {
    const { usuario } = montar("/facturas");
    await tablaFacturas();
    await usuario.click(screen.getByRole("button", { name: /^Vencidas/ }));
    await waitFor(() => expect(screen.getByLabelText("Estado")).toHaveValue("vencida"));
    await waitFor(() => expect(screen.queryByText("T-1301")).not.toBeInTheDocument());
    expect(screen.getByText("A-4410")).toBeInTheDocument();
  });

  it("Con alertas y luego Todas quitan los filtros rápidos", async () => {
    const { usuario } = montar("/facturas?severidad=bloqueante");
    await screen.findByText("SL-077");
    await usuario.click(screen.getByRole("button", { name: /^Con alertas/ }));
    await waitFor(() =>
      expect(screen.getByRole("checkbox", { name: "Solo con alertas abiertas" })).toBeChecked(),
    );
    expect(screen.getByRole("checkbox", { name: "Solo bloqueadas para pago" })).not.toBeChecked();
    await usuario.click(screen.getByRole("button", { name: /^Todas/ }));
    await waitFor(() =>
      expect(screen.getByRole("checkbox", { name: "Solo con alertas abiertas" })).not.toBeChecked(),
    );
    expect(await screen.findByText("T-1301")).toBeInTheDocument();
  });
});

describe("facturas: una sola insignia por fila (criterio 2)", () => {
  it("nombra el motivo del bloqueo o de la alerta y marca el nivel de la fila", async () => {
    montar("/facturas");
    const tabla = await tablaFacturas();
    await waitFor(() => expect(filaDe(tabla, "SL-077")).toHaveTextContent("Bloqueada · 69-B"));
    expect(filaDe(tabla, "A-4503")).toHaveTextContent("Bloqueada · Duplicado");
    expect(filaDe(tabla, "L-550")).toHaveTextContent("Alerta · RFC");
    expect(filaDe(tabla, "SL-077")).toHaveAttribute("data-nivel", "bloqueante");
    expect(filaDe(tabla, "L-550")).toHaveAttribute("data-nivel", "alerta");
    expect(filaDe(tabla, "T-1301")).toHaveAttribute("data-nivel", "neutral");
    for (const folio of ["SL-077", "L-550", "T-1301", "EN-90288"]) {
      expect(filaDe(tabla, folio).querySelectorAll(".insignia")).toHaveLength(1);
    }
    expect(filaDe(tabla, "EN-90288")).toHaveTextContent("Pagada");
  });

  it("separa el código de la moneda extranjera del importe", async () => {
    montar("/facturas?moneda=USD");
    const tabla = await screen.findByRole("table", { name: "Facturas" });
    const fila = await waitFor(() => filaDe(tabla, "INT-2026-118"));
    const codigos = fila.querySelectorAll(".codigo-moneda");
    expect(Array.from(codigos, (c) => c.textContent)).toContain("USD");
  });
});

describe("tablero: cifras clave y tarjetas por rol (criterio 3)", () => {
  it("la franja muestra adeudo, vence en 7 días, vencido y por aprobar", async () => {
    montar("/");
    const franja = await screen.findByRole("region", { name: "Cifras clave" });
    expect(within(franja).getByText("Adeudo total")).toBeInTheDocument();
    expect(within(franja).getByText("Vence en 7 días")).toBeInTheDocument();
    const vencido = within(franja).getByText("Vencido").closest("div") as HTMLElement;
    expect(vencido).toHaveTextContent("$538,340.00");
    expect(vencido).toHaveTextContent("5 facturas");
    expect(within(franja).getByText("Por aprobar")).toBeInTheDocument();
    const vence = within(franja).getByText("Vence en 7 días").closest("div") as HTMLElement;
    expect(vence).toHaveTextContent("En 30 días: $554,231.17, 8 facturas");
  });

  it("al capturista le pide revisar alertas y le dice que la propuesta espera", async () => {
    montar("/", { sesion: "capturista" });
    const atencion = await screen.findByRole("region", { name: "Requiere atención" });
    expect(
      within(atencion).getByRole("link", { name: /4 facturas con alertas.*Revisar/ }),
    ).toHaveAttribute("href", "/facturas?con_alertas=true");
    expect(within(atencion).getByRole("link", { name: /2 facturas bloqueadas/ })).toHaveAttribute(
      "href",
      "/facturas?severidad=bloqueante",
    );
    expect(
      within(atencion).getByRole("link", { name: /1 propuesta espera aprobación/ }),
    ).toHaveAttribute("href", "/propuestas?estado=pendiente");
  });

  it("al aprobador le pide decidir la propuesta y resolver alertas", async () => {
    montar("/", { sesion: "aprobador" });
    const atencion = await screen.findByRole("region", { name: "Requiere atención" });
    expect(
      within(atencion).getByRole("link", { name: /1 propuesta por aprobar.*Decidir/ }),
    ).toHaveAttribute("href", "/propuestas?estado=pendiente");
    expect(
      within(atencion).getByRole("link", { name: /4 facturas con alertas.*Resolver/ }),
    ).toBeInTheDocument();
  });
});

describe("detalle de propuesta (criterio 4)", () => {
  it("nombra las excluidas por folio, no por id", async () => {
    montar("/propuestas/3", { sesion: "aprobador" });
    const titulo = await screen.findByRole("heading", { name: "Facturas que se dejaron fuera" });
    const seccion = titulo.closest("section") as HTMLElement;
    expect(await within(seccion).findByRole("link", { name: "SL-077" })).toHaveAttribute(
      "href",
      "/facturas/111",
    );
    expect(await within(seccion).findByRole("link", { name: "A-4503" })).toHaveAttribute(
      "href",
      "/facturas/114",
    );
    expect(within(seccion).queryByText(/Factura 11\d/)).not.toBeInTheDocument();
  });

  it("dice cuánto sobra del presupuesto", async () => {
    montar("/propuestas/3", { sesion: "aprobador" });
    const resumen = await screen.findByRole("region", { name: "Montos de la propuesta" });
    expect(within(resumen).getByText("Sobra del presupuesto").closest("div")).toHaveTextContent(
      "$16,249.20",
    );
  });

  it("ordena resumen, incluidas, excluidas y al final la barra de decisión", async () => {
    montar("/propuestas/3", { sesion: "aprobador" });
    const aprobar = await screen.findByRole("button", { name: "Aprobar y registrar 3 pagos" });
    const orden = [
      screen.getByRole("region", { name: "Montos de la propuesta" }),
      screen.getByRole("heading", { name: "Facturas incluidas" }),
      screen.getByRole("heading", { name: "Facturas que se dejaron fuera" }),
      aprobar,
    ];
    for (let i = 1; i < orden.length; i++) {
      const anterior = orden[i - 1] as HTMLElement;
      const actual = orden[i] as HTMLElement;
      expect(anterior.compareDocumentPosition(actual) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
    }
    expect(aprobar.closest(".barra-decision")).not.toBeNull();
  });
});

describe("asistente legible (criterio 5)", () => {
  it("resalta la cifra clave y nombra la herramienta en español con su nombre técnico", async () => {
    const { usuario, container } = montar("/asistente");
    await usuario.type(
      await screen.findByLabelText("Tu pregunta"),
      "¿Cuánto le debemos a Aceros del Norte?",
    );
    await usuario.click(screen.getByRole("button", { name: "Preguntar" }));
    await usuario.click(await screen.findByText("Cómo lo calculé"));
    const cifras = container.querySelectorAll(".turno-asistente .cifra-clave");
    expect(Array.from(cifras, (c) => c.textContent)).toEqual(["$608,648.00"]);
    expect(screen.getByText("Adeudo por proveedor")).toBeInTheDocument();
    expect(screen.getByText("adeudo_por_proveedor").tagName).toBe("CODE");
  });
});

describe("conceptos sin ceros sobrantes (criterio 6)", () => {
  it("muestra cantidad y valor unitario con dos decimales cuando sobran ceros", async () => {
    montar("/facturas/101");
    const tabla = await screen.findByRole("table", { name: "Conceptos del comprobante" });
    expect(tabla).not.toHaveTextContent(/\d\.0{3,}/);
    expect(within(tabla).getAllByText("$184,500.00").length).toBeGreaterThan(0);
    expect(within(tabla).getByText("1.00")).toBeInTheDocument();
  });
});
