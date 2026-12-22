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

- Registro, cuentas, personas, gastos divididos en partes iguales y saldos.
- Grupos de cuentas, que se resuelven con una sola tanda de transferencias.
- Enlace de invitación, para que cada persona se asocie a su nombre o se agregue.
- Opciones de pago en el perfil, visibles para quien tiene que pagar.
- Un soporte por gasto: foto o PDF de máximo 3 MB, guardado en la base de datos.
- Pagos periódicos (cada semana, mes o año), que se convierten en gastos en su fecha, con avisos dentro de la aplicación.

Aún no incluye avisos por correo ni recuperación de contraseña.

Mientras la aplicación corra solo en tu computador, los enlaces de invitación solo abren allí. Para compartirlos hay que publicarla.

## Publicarla

Usa una base de datos PostgreSQL y sirve la aplicación por HTTPS:

1. Define `DATABASE_URL` (hay un ejemplo en `.env.example`).
2. Ejecuta `npm run db:migrate` con cada versión nueva.
3. Ejecuta `npm run build` y luego `npm run start`.

En Railway, el servicio de la aplicación usa `npm run db:migrate` como «Pre-deploy Command» y `/entrar` como «Healthcheck Path», y toma `DATABASE_URL` del servicio de PostgreSQL.

## Para desarrollar

- `src/lib/balances.ts`: división de gastos, saldos y transferencias.
- `src/server/`: base de datos, usuarios y permisos.
- `src/app/actions.ts`: cambios que la interfaz puede pedir, con sus validaciones.
- Después de cambiar `src/server/schema.ts`, ejecuta `npm run db:generate`.

Pruebas: `npm run typecheck`, `npm test` y `npm run build && npm run test:e2e`. La última necesita `npx playwright install chromium` la primera vez.
