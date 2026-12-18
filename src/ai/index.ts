import { config } from '../config/index.js';
import type { MessageClassifier } from './classifier.js';
import { ClaudeClassifier } from './providers/claude.classifier.js';
import { FakeClassifier } from './providers/fake.classifier.js';

/**
 * Proveedores disponibles. Para sumar uno nuevo: crear su archivo en `providers/`
 * (implementando MessageClassifier) y agregarlo acá.
 */
const proveedores = {
  claude: () => {
    if (!config.ai.apiKey) {
      throw new Error('AI_PROVIDER=claude necesita ANTHROPIC_API_KEY en el .env');
    }
    return new ClaudeClassifier({ apiKey: config.ai.apiKey, modelo: config.ai.model });
  },
  fake: () => new FakeClassifier(),
} satisfies Record<string, () => MessageClassifier>;

/** Devuelve el clasificador configurado en el .env (AI_PROVIDER). */
export function crearClasificador(): MessageClassifier {
  const elegido = config.ai.provider === 'auto' ? (config.ai.apiKey ? 'claude' : 'fake') : config.ai.provider;
  return proveedores[elegido]();
}
