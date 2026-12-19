# Infinity · Sincronización de reservas, pagos y mensajes.

Ejercicio técnico. Un programa que:

1. Lee las reservas y carga los clientes en un CRM simulado, sin duplicarlos.
2. Procesa los avisos de pago y actualiza el estado de cada reserva, sin registrar ningún pago dos veces.
3. Clasifica con IA los mensajes de los clientes y deja para revisión humana los casos dudosos.

Se puede correr todas las veces que se quiera: la segunda corrida no cambia nada.

**Tiempo:** me llevó entre 3 y 4 horas, más que las 2 sugeridas. Primero leí y analicé los tres archivos completos, y recién después armé las reglas, para que resolvieran el tipo de problema y no solo los casos puntuales de estos datos.

## Cómo correrlo

Requisitos: Node 22 o superior y Docker.

```bash
npm install
cp .env.example .env     # necesario; cargar ANTHROPIC_API_KEY ahí es opcional
npm run db:up            # levanta Postgres en Docker
npm run sync             # primera corrida: crea todo
npm run sync             # segunda corrida: no cambia nada
npm run web              # interfaz de solo lectura en http://localhost:3000
```

- `npm run db:reset` vacía la base y `npm test` corre los tests de reglas y normalizadores (no necesitan la base).
- `npm run test:db` corre el test de idempotencia: ejecuta el programa dos veces contra Postgres y comprueba que la base queda idéntica. Usa una base aparte (`infinity_test`), así que no toca los datos cargados.
- El sync imprime una línea por aviso de pago, con lo que se hizo y qué regla lo decidió (`LOG_DETALLE=false` lo apaga).
- **Sin API key** funciona igual: usa un clasificador por palabras clave y lo avisa en la consola. Con `ANTHROPIC_API_KEY` usa Claude.

## Resultado con los datos de ejemplo

| | Corrida 1 | Corrida 2 |
|---|---|---|
| Clientes creados | 19 | 0 |
| Reservas creadas | 22 | 0 |
| Avisos de pago salteados por ya procesados | 1 de 11 | 11 de 11 |
| Pagos registrados | 5 | 0 |
| Reservas confirmadas por un pago | 4 | 0 |
| Mensajes clasificados (llamadas a la IA) | 10 | 0 |
| Casos nuevos para revisión humana | 17 | 0 |

Los 17 casos son 5 de reservas, 4 de pagos y 8 de mensajes (sobre 6 mensajes distintos). Los de mensajes pueden variar levemente entre corridas desde cero, porque dependen de la respuesta del modelo.

## Cómo evito que un pago se registre dos veces

La garantía la da la base de datos. El código no pregunta antes "¿este pago ya existe?": intenta insertarlo y actúa según lo que responde la base, así no queda una ventana entre la consulta y la inserción.

1. **El mismo evento no entra dos veces.** `avisos_pago.evento_id` es `PRIMARY KEY` y se inserta con `ON CONFLICT DO NOTHING`. Si la base no insertó nada, el aviso ya estaba procesado y se corta ahí ([avisos.repo.ts](src/db/repositories/avisos.repo.ts)).
2. **Segunda barrera.** `pagos.evento_id` es `UNIQUE`: aunque fallara el paso anterior, la base rechaza un segundo pago del mismo evento.
3. **Todo o nada.** Registrar el aviso y procesarlo van en la misma transacción ([pagos.service.ts](src/services/pagos.service.ts)). Si algo falla, se deshace todo y el aviso se reintenta en la próxima corrida.
4. **Sin carreras.** La reserva se bloquea con `SELECT ... FOR UPDATE` mientras se procesa su pago.

Hay dos tipos de "pago duplicado". El **mismo aviso que llega dos veces** (`evt_002`) lo frena la base. **Dos cobros distintos sobre la misma reserva** (`evt_007` y `evt_008`) tienen IDs distintos, así que es un problema de negocio: el primero confirma la reserva y el segundo cae en la regla `reserva-ya-pagada` y va a revisión.

El mismo criterio se usa en clientes (índice único por email), reservas (`reserva_id` como clave), revisiones (única por entidad y regla) y mensajes (no se vuelve a llamar a la IA si ya están clasificados con el mismo modelo y la misma versión del prompt).

## Problemas que encontré en los datos

| Problema | Dónde | Qué hace el programa |
|---|---|---|
| Fila repetida idéntica | R-1007 | La saltea |
| Mismo cliente con el email en mayúsculas o con espacios | R-1005, R-1013 | Normaliza el email y los unifica con R-1001 y R-1002 |
| Mismo cliente con dos reservas | R-1004, R-1021 | Un cliente, dos reservas (es válido) |
| Email vacío o inválido (`federico.castro@gmail`) | R-1006, R-1014 | No lo corrige; identifica al cliente por teléfono; revisión |
| Monto negativo o vacío | R-1008, R-1016 | Carga la reserva sin monto; revisión |
| Fecha en formato `DD/MM/YYYY` | R-1009 | La convierte; revisión de severidad baja |
| Mismo evento dos veces | evt_002 | Lo registra una sola vez |
| Dos cobros sobre la misma reserva | evt_007, evt_008 | Aplica el primero; el segundo va a revisión |
| Pago menor al monto de la reserva | evt_005 | Registra el pago, deja la reserva pendiente; revisión |
| Pago para una reserva que no existe | evt_006 | Revisión |
| Pago aprobado sobre reserva cancelada | evt_009 | No lo aplica; revisión |
| Pago rechazado o pendiente | evt_003, evt_010 | Lo guarda como ignorado, con el motivo; la reserva no cambia |
| Mensaje vago | M-05 | Confianza baja; revisión |
| Dos pedidos en un mensaje | M-06 | Dos categorías; revisión |
| El cliente se contradice con la fecha | M-01 | Revisión, indicando qué hay que aclarar |
| Pedido de cancelación | M-07 | Siempre revisión |
| Reporta un problema de pago, pero la reserva figura confirmada | M-04, M-09 | Revisión, con los pagos que tenemos registrados |

## Decisiones que tomé

- **Nunca se adivina.** Un dato que no se entiende no se corrige en silencio: se carga lo que se pueda y el resto va a revisión. La alerta de un monto faltante sugiere el valor de otras reservas del mismo viaje, pero no lo aplica.
- **El email identifica al cliente**, como en HubSpot. Si falta o es inválido, se usa el teléfono.
- **El estado de una reserva solo lo cambian los pagos.** Si no, releer la planilla desharía una confirmación. Si alguien lo cambia a mano en la planilla (una cancelación), no se aplica pero va a revisión.
- **Pago parcial:** la plata entró, así que se registra. La reserva sigue pendiente y se confirma sola si otro pago completa el saldo.
- **La IA clasifica; las reglas deciden qué va a revisión.** La confianza del modelo es una estimación, así que solo dos reglas dependen de su criterio (`confianza-baja` y `mensaje-ambiguo`); las demás son deterministas.
- **Las cancelaciones siempre las mira una persona**, por más segura que esté la IA.
- **Los avisos se procesan por fecha del evento**, no por el orden del archivo.
- **Una transacción por fila:** si una falla, las demás se procesan igual.

## Qué dejé afuera y por qué

| Qué | Por qué | Qué pasa hoy |
|---|---|---|
| Integraciones reales (Airtable, HubSpot, webhooks) | La consigna permitía simularlas | Habría que reemplazar los lectores de `src/sources/` y los repositorios |
| Aplicar solos los cambios de estado de la planilla | Cancelar implica decidir sobre plata ya cobrada | Se detectan y van a revisión |
| Cliente que aparece sin email y después con email | Requiere una política de fusión de contactos | Quedaría duplicado |
| Normalización real de teléfonos | Haría falta una librería | El mismo número escrito distinto cuenta como dos |
| Otros formatos de fecha y monto (`29 de mayo`, `4.200,00`) | Fuera de los datos de ejemplo | Van a revisión; se agrega un paso al normalizador |
| Otras monedas, reembolsos y contracargos | Fuera del alcance | Todo se asume en USD; un estado desconocido va a revisión |
| Resolver revisiones desde la interfaz | Prioricé la lógica | La interfaz es de solo lectura |
| Limpiar revisiones al reclasificar mensajes | Caso de borde | Si cambia el modelo o el prompt, quedan las alertas anteriores |
| Clasificación en paralelo o por lotes | Son 10 mensajes | Con miles sería lento |

## Cómo usé la IA

El código lo escribió Claude Code. El diseño es mío: qué se construye, cómo se organiza y qué hace en cada caso lo definí yo, y la IA lo pasó a código. Antes de pedirle nada leí los tres archivos completos para entender qué datos venían mal y qué tipo de errores había que cubrir.

**Lo que definí yo**

- **Stack:** Node.js con TypeScript estricto, PostgreSQL en Docker, SQL plano con `pg` en lugar de un ORM, zod para validar lo que entra y Vitest.
- **Arquitectura:** las capas de `src/` (lectores, normalizadores, reglas, servicios que orquestan, repositorios con todo el SQL y un único lugar para la configuración), y que reglas, normalizadores y proveedor de IA se puedan agregar o sacar sin tocar el resto.
- **Base de datos:** tablas, relaciones y restricciones (email único, `reserva_id` como clave, estado como enum), y que la idempotencia la garantice la base y no consultas previas.
- **Reglas de negocio:** qué se carga, qué se saltea, qué va a revisión y con qué severidad.
- **Prompt:** las categorías, qué devuelve el modelo, cuándo un mensaje es ambiguo y que los ejemplos no sean los mensajes de prueba.

**Cómo trabajé:** por etapas, una por commit. En cada una le pasé lo que había definido, le pedí el plan, corregí lo que no coincidía con mi diseño y recién ahí lo escribió. Después leí el código, corrí el programa y comprobé el resultado, incluida la segunda corrida sin cambios.

La IA también propuso cosas que evalué y acepté: separar `avisos_pago` de `pagos`, comparar montos en centavos, que el estado no se pise al releer la planilla y el campo de ambigüedad en los mensajes.
