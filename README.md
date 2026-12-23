# QUITT

Aplicación web para dividir gastos entre varias personas.

## Abrirla en tu computador

Necesitas [Node.js](https://nodejs.org) 22 o más reciente. En una terminal, dentro de esta carpeta:

```
npm install
npm run dev
```

Abre http://localhost:3000. No hay que instalar una base de datos: los datos quedan en la carpeta `.data`. Para empezar de cero, cierra la aplicación y borra esa carpeta.

## Qué incluye

- Registro con nombres y apellidos (se guardan por separado y en mayúscula), fecha de nacimiento y origen, que solo ve cada persona, y sus formas de pago si las quiere poner de una vez.
- Quitts (listas de gastos compartidos), personas, gastos y saldos. Cada gasto o pago periódico se divide a partes iguales, por partes o por importes.
- Se puede instalar desde el navegador, en computador, Android y iPhone. El enlace `/instalar` muestra solo lo que sirve en el dispositivo donde se abre.
- Grupos de quitts, que se resuelven con una sola tanda de transferencias. Un grupo se comparte con su propio enlace, y sus participantes salen ya puestos en cada quitt nuevo.
- Enlace de invitación, para que cada persona se asocie a su nombre o se agregue.
- Opciones de pago en el perfil, visibles para quien tiene que pagar.
- Un soporte por gasto: foto o PDF de máximo 3 MB, guardado en la base de datos.
- Pagos periódicos (cada semana, mes o año), que se convierten en gastos en su fecha, con avisos dentro de la aplicación. Pueden empezar en una fecha pasada, y entonces se registran todos los cobros hasta hoy.
- Un comprobante de la transferencia de cada persona en cada cobro periódico: foto o PDF de máximo 3 MB.

- Un registro de quién agrega, cambia o elimina algo en cada quitt.
- Palabra secreta con pista para recuperar la contraseña sin correos.
- Confirmación del correo y recuperación por correo, solo si se configura un servicio de correo.
- Una copia de seguridad diaria, cuando hay un lugar donde guardarla.

Aún no incluye avisos por correo de los pagos periódicos.

Mientras la aplicación corra solo en tu computador, los enlaces de invitación solo abren allí. Para compartirlos hay que publicarla.

## Publicarla

Usa una base de datos PostgreSQL y sirve la aplicación por HTTPS:

1. Define `DATABASE_URL` (hay un ejemplo en `.env.example`).
2. Ejecuta `npm run db:migrate` con cada versión nueva.
3. Ejecuta `npm run build` y luego `npm run start`.

En Railway, el servicio de la aplicación usa `npm run db:migrate` como «Pre-deploy Command» y `/entrar` como «Healthcheck Path», y toma `DATABASE_URL` del servicio de PostgreSQL.

### Correos (opcional)

Se envían con [Brevo](https://www.brevo.com). Define `BREVO_API_KEY` y `EMAIL_FROM` (un remitente verificado en Brevo). Los enlaces usan `APP_URL` o, en Railway, el dominio del servicio. Sin estas variables, QUITT funciona igual, pero no pide confirmar el correo, y la contraseña se recupera con la palabra secreta de cada persona.

### Copias de seguridad

Se guardan cada día en un bucket compatible con S3 y se conservan 30 días. Define `BACKUP_BUCKET`, `BACKUP_ENDPOINT`, `BACKUP_REGION`, `BACKUP_ACCESS_KEY_ID` y `BACKUP_SECRET_ACCESS_KEY`. No incluyen las sesiones abiertas.

Para restaurar la más reciente, crea una base de datos vacía y ejecuta con su `DATABASE_URL`:

```
npm run db:migrate
npm run db:restore -- ultima
```

En vez de `ultima` puedes dar la ruta de un archivo.

## Para desarrollar

- `src/lib/balances.ts`: división de gastos, saldos y transferencias.
- `src/server/`: base de datos, usuarios y permisos.
- `src/app/actions.ts`: cambios que la interfaz puede pedir, con sus validaciones.
- Después de cambiar `src/server/schema.ts`, ejecuta `npm run db:generate`.

Pruebas: `npm run typecheck`, `npm test` y `npm run build && npm run test:e2e`. La última necesita `npx playwright install chromium` la primera vez.
