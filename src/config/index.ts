import { existsSync } from 'node:fs';
import { z } from 'zod';
import type { CategoriaMensaje } from '../domain/mensaje.js';

// Único lugar donde se lee el entorno. El resto del código importa `config`
// y nunca toca `process.env` directamente.
if (existsSync('.env')) process.loadEnvFile('.env');

const vacioComoAusente = (v: string | undefined) => (v ? v : undefined);

const schema = z.object({
  DATABASE_URL: z.string().url(),
  DATA_DIR: z.string().default('./data'),
  // 'auto' = usa Claude si hay API key; si no, el clasificador sin IA.
  AI_PROVIDER: z.enum(['auto', 'claude', 'fake']).default('auto'),
  AI_MODEL: z.string().optional().transform(vacioComoAusente).default('claude-opus-5-5'),
  ANTHROPIC_API_KEY: z.string().optional().transform(vacioComoAusente),
  AI_CONFIDENCE_THRESHOLD: z.coerce.number().min(0).max(1).default(0.75),
  WEB_PORT: z.coerce.number().int().positive().default(3000),
  // Muestra por consola qué se hizo con cada aviso de pago.
  LOG_DETALLE: z.enum(['true', 'false']).default('true'),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const detalle = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
  console.error(`Configuración inválida. Revisá tu .env (ver .env.example):\n${detalle}`);
  process.exit(1);
}

/** Categorías que siempre mira una persona, por más segura que esté la IA. */
const CATEGORIAS_SENSIBLES: readonly CategoriaMensaje[] = ['cancelacion'];

export const config = {
  databaseUrl: parsed.data.DATABASE_URL,
  dataDir: parsed.data.DATA_DIR,
  webPort: parsed.data.WEB_PORT,
  logDetalle: parsed.data.LOG_DETALLE === 'true',
  ai: {
    provider: parsed.data.AI_PROVIDER,
    model: parsed.data.AI_MODEL,
    apiKey: parsed.data.ANTHROPIC_API_KEY,
    /** Por debajo de este valor, la clasificación va a revisión humana. */
    confidenceThreshold: parsed.data.AI_CONFIDENCE_THRESHOLD,
    categoriasSensibles: CATEGORIAS_SENSIBLES,
  },
} as const;

export type Config = typeof config;
