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

- `npm run db:reset` vacía la base para empezar de cero.
- `npm test` corre los tests (no necesitan la base).
- **Sin API key** el programa funciona igual: usa un clasificador por palabras clave y lo avisa en la consola. Con `ANTHROPIC_API_KEY` en el `.env` usa Claude.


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

Los 17 casos para revisión son 5 de reservas, 4 de pagos y 8 de mensajes (sobre 6 mensajes distintos). La cantidad de mensajes puede variar levemente entre corridas desde cero, porque depende de la respuesta del modelo.

## Cómo evito que un pago se registre dos veces

La garantía la da la base de datos. El código no pregunta antes "¿este pago ya existe?": intenta insertarlo y actúa según lo que responde la base. Así no queda una ventana entre la consulta y la inserción en la que otro proceso pueda meter el mismo pago.

1. **El mismo evento no entra dos veces.** `avisos_pago.evento_id` es `PRIMARY KEY`. El aviso se inserta con `ON CONFLICT (evento_id) DO NOTHING`; si la base no insertó nada, el aviso ya se había procesado y se corta ahí ([avisos.repo.ts](src/db/repositories/avisos.repo.ts)).
2. **Segunda barrera.** `pagos.evento_id` es `UNIQUE`: aunque fallara el paso anterior, la base rechaza un segundo pago del mismo evento.
3. **Todo o nada.** Registrar el aviso y procesarlo van en una misma transacción. Si algo falla, se deshace también el registro y el aviso se reintenta en la próxima corrida.
4. **Sin carreras.** La reserva se bloquea con `SELECT ... FOR UPDATE` mientras se procesa su pago.

Hay dos tipos de "pago duplicado" y se resuelven distinto:

- **El mismo aviso que llega dos veces** (`evt_002`): lo frena la base, como se describe arriba.
- **Dos cobros distintos sobre la misma reserva** (`evt_007` y `evt_008`): tienen IDs distintos, así que es un problema de negocio. El primero confirma la reserva y el segundo cae en la regla `reserva-ya-pagada` y va a revisión como posible doble cobro.

El mismo criterio se usa en el resto: clientes (índice único por email), reservas (`reserva_id` como clave), revisiones (única por entidad y regla) y mensajes (no se vuelve a llamar a la IA si ya están clasificados con el mismo modelo y la misma versión del prompt).

## Problemas que encontré en los datos

**Reservas**

| Problema | Dónde | Qué hace el programa |
|---|---|---|
| Fila repetida idéntica | R-1007 | La saltea |
| Mismo cliente con el email en mayúsculas o con espacios | R-1005, R-1013 | Normaliza el email y los unifica con R-1001 y R-1002 |
| Mismo cliente con dos reservas | R-1004 y R-1021 | Un cliente, dos reservas (es válido) |
| Email vacío | R-1006 | Identifica al cliente por teléfono; revisión |
| Email inválido (`federico.castro@gmail`) | R-1014 | No lo corrige; identifica por teléfono; revisión |
| Monto negativo | R-1008 | Carga la reserva sin monto; revisión |
| Monto vacío | R-1016 | Carga la reserva sin monto; revisión |
| Fecha en formato `DD/MM/YYYY` | R-1009 | La convierte; revisión de severidad baja para confirmar |

**Avisos de pago**

| Problema | Dónde | Qué hace el programa |
|---|---|---|
| Mismo evento dos veces | evt_002 | Lo registra una sola vez |
| Dos cobros sobre la misma reserva | evt_007, evt_008 | Aplica el primero; el segundo va a revisión |
| Pago menor al monto de la reserva | evt_005 | Registra el pago, deja la reserva pendiente; revisión |
| Reserva que no existe | evt_006 (R-9999) | Revisión |
| Pago aprobado sobre reserva cancelada | evt_009 | No lo aplica; revisión |
| Pago rechazado o pendiente | evt_003, evt_010 | Lo guarda como ignorado; la reserva no cambia |

**Mensajes**

| Problema | Dónde | Qué hace el programa |
|---|---|---|
| Mensaje vago | M-05 | Confianza baja; revisión |
| Dos pedidos en un mensaje | M-06 | Dos categorías; revisión |
| El cliente se contradice con la fecha | M-01 | Revisión, indicando qué hay que aclarar |
| Pedido de cancelación | M-07 | Siempre revisión |
| Reporta un problema de pago, pero la reserva figura confirmada | M-04, M-09 | Revisión, con los pagos que tenemos registrados |

## Decisiones que tomé

- **Nunca se adivina.** Un dato que no se entiende nunca se corrige en silencio: se carga lo que se pueda y el resto va a revisión. Por eso el email inválido no se "arregla" y los montos faltantes quedan vacíos (la alerta sugiere el valor de otras reservas del mismo viaje, pero no lo aplica).
- **El email identifica al cliente**, como en HubSpot. Si falta o es inválido, se usa el teléfono.
- **El estado de una reserva solo lo cambian los pagos.** Se toma de la planilla al crearla y después no se pisa. Si no, volver a leer la planilla desharía una confirmación hecha por un pago.
- **Pago parcial:** la plata entró, así que el pago se registra. La reserva sigue pendiente y se confirma sola si otro pago completa el saldo.
- **La IA clasifica; las reglas deciden qué va a revisión.** La confianza que informa el modelo es una estimación, no una medida exacta. Por eso solo dos reglas dependen de su criterio (`confianza-baja` y `mensaje-ambiguo`); las demás son deterministas.
- **Las cancelaciones siempre las mira una persona**, por más segura que esté la IA.
- **Los avisos se procesan por fecha del evento**, no por el orden del archivo.
- **Una transacción por fila.** Si una fila falla, las demás se procesan igual.

## Qué dejé afuera y por qué

| Qué | Por qué | Qué pasaría hoy |
|---|---|---|
| Integraciones reales (Airtable, HubSpot, webhooks) | La consigna permitía simularlas | Habría que reemplazar los lectores de `src/sources/` y los repositorios |
| Test automático de "correr dos veces no duplica" | Lo verifiqué corriendo el programa; los tests cubren reglas y normalizadores | No hay un test que lo proteja ante cambios futuros |
| Cambios de estado hechos en la planilla (por ejemplo, una cancelación manual) | El estado solo lo cambian los pagos | No se toman |
| Cliente que primero aparece sin email y después con email | Requiere una política de fusión de contactos | Quedaría duplicado |
| Normalización real de teléfonos | Haría falta una librería | El mismo número escrito distinto cuenta como dos |
| Otros formatos de fecha y monto (`29 de mayo`, `4.200,00`) | Fuera de los datos de ejemplo | Van a revisión; se resuelve agregando un paso al normalizador |
| Otras monedas, reembolsos y contracargos | Fuera del alcance | Todo se asume en USD; un estado desconocido va a revisión |
| Resolver revisiones desde la interfaz | Prioricé la lógica | La interfaz es de solo lectura |
| Limpiar revisiones al reclasificar mensajes | Caso de borde | Si cambia el modelo o el prompt, quedan las alertas anteriores |
| Clasificación en paralelo o por lotes | Son 10 mensajes | Con miles sería lento |

## Cómo usé la IA

**Para programar**

El código lo escribió Claude Code. El diseño es mío: qué se construye, cómo se organiza y qué hace en cada caso lo definí yo, y la IA lo pasó a código.

Antes de pedirle nada leí los tres archivos completos y entendí el problema: qué datos venían mal, qué casos se repetían y qué tipo de errores había que cubrir. Con eso armé el diseño y recién después empecé a generar código.

Lo que definí yo:

- **Stack.** Node.js con TypeScript en modo estricto, PostgreSQL en Docker, SQL plano con `pg` en lugar de un ORM, zod para validar todo lo que entra y Vitest para los tests.
- **Arquitectura.** La separación en capas de `src/`: lectores de archivos, normalizadores, reglas, servicios que orquestan, repositorios con todo el SQL y un único lugar que lee la configuración. También que las reglas de negocio vivan fuera de los servicios, una por archivo, para poder agregar o sacar una sin tocar el resto, y el mismo criterio para los normalizadores y para el proveedor de IA.
- **Base de datos.** Las tablas, sus relaciones y las restricciones: email único por cliente, `reserva_id` como clave, el estado de la reserva como enum, y que la idempotencia la garantice la base con claves únicas y no el código con consultas previas.
- **Reglas de negocio.** Qué se hace en cada caso: qué se carga, qué se saltea, qué va a revisión humana y con qué severidad. Por ejemplo, que un dato dudoso nunca se corrija en silencio, que ningún dato de origen se modifique, que las cancelaciones siempre las mire una persona y que un email faltante sea de severidad alta.
- **Prompt del clasificador.** Las categorías, qué tiene que devolver el modelo, cuándo un mensaje se considera ambiguo y que los ejemplos del prompt no sean los mensajes de prueba.

Cómo trabajé con la IA:

- **Por etapas**, una por commit: proyecto y esquema, reservas y clientes, pagos, mensajes, interfaz.
- **Plan antes que código.** En cada etapa le pasé lo que había definido y le pedí que me explicara cómo lo iba a implementar. Corregí lo que no coincidía con mi diseño y recién ahí lo escribió.
- **Revisión y prueba.** Leí el código de cada etapa, corrí el programa contra los datos y comprobé que el resultado fuera el esperado, incluida la segunda corrida sin cambios.

La IA también propuso algunas cosas durante los planes. Las evalué y acepté estas: separar `avisos_pago` de `pagos`, comparar montos en centavos, que el estado de la reserva no se pise al releer la planilla y el campo de ambigüedad en los mensajes. La decisión de incluirlas fue mía.

