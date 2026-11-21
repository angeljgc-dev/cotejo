/**
 * Convierte el texto del asistente en bloques que la vista dibuja con elementos React. Solo
 * reconoce lo que el modelo usa de verdad (párrafos, viñetas, negritas y marcas de cita); todo
 * lo demás, incluido cualquier HTML, se queda como texto literal.
 */

export type Trozo =
  | { clave: string; tipo: "texto"; texto: string; negrita: boolean }
  | { clave: string; tipo: "cita"; fragmentoId: number; marca: string; negrita: boolean };

export interface Renglon {
  clave: string;
  trozos: Trozo[];
}

export interface Bloque {
  clave: string;
  tipo: "parrafo" | "lista";
  renglones: Renglon[];
}

const VINETA = /^\s*[-*]\s+/;
// Los asteriscos deben tocar texto por dentro para que "a ** b ** c" no se lea como negrita.
const NEGRITA = /\*\*(?=\S)(.+?)(?<=\S)\*\*/g;
const MARCA_CITA = /\[F:(\d+)\]/g;

/** Parte un tramo en texto y citas; `desde` es su posición en el renglón, para las claves. */
function conCitas(tramo: string, desde: number, negrita: boolean, prefijo: string): Trozo[] {
  const trozos: Trozo[] = [];
  let ultimo = 0;
  const agregarTexto = (fin: number) => {
    if (fin > ultimo) {
      trozos.push({
        clave: `${prefijo}-t${desde + ultimo}`,
        tipo: "texto",
        texto: tramo.slice(ultimo, fin),
        negrita,
      });
    }
  };
  for (const m of tramo.matchAll(MARCA_CITA)) {
    const inicio = m.index ?? 0;
    agregarTexto(inicio);
    trozos.push({
      clave: `${prefijo}-c${desde + inicio}`,
      tipo: "cita",
      fragmentoId: Number(m[1]),
      marca: m[0],
      negrita,
    });
    ultimo = inicio + m[0].length;
  }
  agregarTexto(tramo.length);
  return trozos;
}

function analizarRenglon(contenido: string, clave: string): Renglon {
  const trozos: Trozo[] = [];
  let ultimo = 0;
  for (const m of contenido.matchAll(NEGRITA)) {
    const inicio = m.index ?? 0;
    trozos.push(...conCitas(contenido.slice(ultimo, inicio), ultimo, false, clave));
    // El contenido de la negrita empieza dos caracteres después de los asteriscos.
    trozos.push(...conCitas(m[1] ?? "", inicio + 2, true, clave));
    ultimo = inicio + m[0].length;
  }
  trozos.push(...conCitas(contenido.slice(ultimo), ultimo, false, clave));
  return { clave, trozos };
}

export function analizarRespuesta(texto: string): Bloque[] {
  const bloques: Bloque[] = [];
  let actual: Bloque | null = null;
  const lineas = texto.replace(/\r\n?/g, "\n").split("\n");
  lineas.forEach((linea, n) => {
    if (linea.trim() === "") {
      actual = null;
      return;
    }
    const vineta = VINETA.exec(linea);
    const tipo = vineta ? "lista" : "parrafo";
    if (actual === null || actual.tipo !== tipo) {
      actual = { clave: `b${n}`, tipo, renglones: [] };
      bloques.push(actual);
    }
    const contenido = vineta ? linea.slice(vineta[0].length) : linea;
    actual.renglones.push(analizarRenglon(contenido, `r${n}`));
  });
  return bloques;
}
