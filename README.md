# Parejo (tricount_v2)

Aplicación web para dividir gastos entre varias personas. «Parejo» es un nombre provisional.

## Abrirla en tu computador

Necesitas [Node.js](https://nodejs.org) 22 o más reciente. En una terminal, dentro de esta carpeta:

```
npm install
npm run dev
```

Abre http://localhost:3000. No hay que instalar una base de datos: los datos quedan en la carpeta `.data`. Para empezar de cero, cierra la aplicación y borra esa carpeta.

## Qué incluye

Fase 1: registro, cuentas, personas, gastos divididos en partes iguales, saldos y resolver una cuenta.

Aún no incluye el enlace de invitación, los grupos, las opciones de pago, los pagos periódicos ni la recuperación de contraseña.

## Publicarla

Usa una base de datos PostgreSQL y sirve la aplicación por HTTPS:

1. Define `DATABASE_URL` (hay un ejemplo en `.env.example`).
2. Ejecuta `npm run db:migrate` con cada versión nueva.
3. Ejecuta `npm run build` y luego `npm run start`.

## Para desarrollar

- `src/lib/balances.ts`: división de gastos, saldos y transferencias.
- `src/server/`: base de datos, usuarios y permisos.
- `src/app/actions.ts`: cambios que la interfaz puede pedir, con sus validaciones.
- Después de cambiar `src/server/schema.ts`, ejecuta `npm run db:generate`.

Pruebas: `npm run typecheck`, `npm test` y `npm run build && npm run test:e2e`. La última necesita `npx playwright install chromium` la primera vez.
