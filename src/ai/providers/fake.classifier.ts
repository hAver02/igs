import type { CategoriaMensaje, Clasificacion } from '../../domain/mensaje.js';
import type { EntradaClasificacion, MessageClassifier } from '../classifier.js';

/**
 * Clasificador SIN IA, por palabras clave. Sirve para correr el programa sin API key
 * y para los tests. No entiende el lenguaje: ante la duda devuelve confianza baja
 * para que el mensaje vaya a revisión humana.
 */
export class FakeClassifier implements MessageClassifier {
  readonly proveedor = 'fake';
  readonly modelo = 'palabras-clave';

  async clasificar({ texto }: EntradaClasificacion): Promise<Clasificacion> {
    const t = texto.toLowerCase();

    const especificas: CategoriaMensaje[] = [];
    if (/cancel|reembolso|devoluci[oó]n/.test(t)) especificas.push('cancelacion');
    if (/rechaz|cobro|cobraron|pagu[eé]|tarjeta/.test(t)) especificas.push('problema_pago');
    if (/un d[ií]a antes|un d[ií]a despu[eé]s|cambiar (la|de) fecha|(pasar|mover|adelantar|postergar) (mi|el) viaje/.test(t)) {
      especificas.push('cambio_fecha');
    }
    if (/cambiar el nombre|acompañante|pasajero|corregir/.test(t)) especificas.push('cambio_datos');

    const pregunta = /\?|quer[ií]a saber|saber si|incluye|a qu[eé] hora/.test(t);

    if (especificas.length === 0) {
      return pregunta
        ? { categorias: ['consulta'], confianza: 0.8, motivo: 'Es una pregunta y no coincide con otra categoría.', ambiguedad: null }
        : { categorias: ['otro'], confianza: 0.3, motivo: 'No coincide con ninguna palabra clave.', ambiguedad: null };
    }

    // Un pedido concreto más una pregunta aparte ("... y además saber si ...").
    const categorias: CategoriaMensaje[] =
      pregunta && /adem[aá]s|tambi[eé]n/.test(t) ? [...especificas, 'consulta'] : especificas;

    return {
      categorias,
      confianza: categorias.length === 1 ? 0.8 : 0.6,
      motivo: `Coincide con palabras clave de: ${categorias.join(', ')}.`,
      ambiguedad: null,
    };
  }
}
