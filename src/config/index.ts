import { existsSync } from 'node:fs';
import { z } from 'zod';

// Único lugar donde se lee el entorno. El resto del código importa `config`
// y nunca toca `process.env` directamente.
if (existsSync('.env')) process.loadEnvFile('.env');

const schema = z.object({
  DATABASE_URL: z.string().url(),
  DATA_DIR: z.string().default('./data'),
  ANTHROPIC_API_KEY: z.string().optional().transform((v) => (v ? v : undefined)),
  AI_CONFIDENCE_THRESHOLD: z.coerce.number().min(0).max(1).default(0.75),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const detalle = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
  console.error(`Configuración inválida. Revisá tu .env (ver .env.example):\n${detalle}`);
  process.exit(1);
}

export const config = {
  databaseUrl: parsed.data.DATABASE_URL,
  dataDir: parsed.data.DATA_DIR,
  ai: {
    apiKey: parsed.data.ANTHROPIC_API_KEY,
    confidenceThreshold: parsed.data.AI_CONFIDENCE_THRESHOLD,
  },
} as const;

export type Config = typeof config;
