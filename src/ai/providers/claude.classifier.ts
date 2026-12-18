import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type { Clasificacion } from '../../domain/mensaje.js';
import { ClasificacionInvalidaError, type EntradaClasificacion, type MessageClassifier } from '../classifier.js';
import { clasificacionSchema, construirMensajeUsuario, SYSTEM_PROMPT } from '../prompts/clasificar-mensaje.js';

/** Clasificador que usa la API de Claude con salida estructurada. */
export class ClaudeClassifier implements MessageClassifier {
  readonly proveedor = 'claude';
  readonly modelo: string;
  private readonly client: Anthropic;

  constructor(opciones: { apiKey: string; modelo: string }) {
    this.modelo = opciones.modelo;
    this.client = new Anthropic({ apiKey: opciones.apiKey });
  }

  async clasificar(entrada: EntradaClasificacion): Promise<Clasificacion> {
    // Los errores de red, credenciales o límite de uso se propagan tal cual
    // (el SDK ya reintenta solo): el mensaje queda sin clasificar y se reintenta
    // en la próxima corrida.
    const respuesta = await this.client.messages.parse({
      model: this.modelo,
      max_tokens: 4000,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: construirMensajeUsuario(entrada) }],
      output_config: {
        effort: 'low', // clasificar un mensaje corto no necesita razonamiento profundo
        format: zodOutputFormat(clasificacionSchema),
      },
    });

    if (respuesta.stop_reason === 'refusal') {
      throw new ClasificacionInvalidaError('El modelo se negó a clasificar el mensaje.');
    }
    if (respuesta.stop_reason === 'max_tokens') {
      throw new ClasificacionInvalidaError('La respuesta del modelo quedó cortada.');
    }
    if (!respuesta.parsed_output) {
      throw new ClasificacionInvalidaError('El modelo devolvió una respuesta con formato inválido.');
    }
    return respuesta.parsed_output;
  }
}
