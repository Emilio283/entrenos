# Entrenos

Contador anual de entrenamientos entre Dikran, Javo, Nemo y Fede.

- **Cómo vamos:** ranking del año, con un botón para sumar un entreno a cada uno.
- **Por tipo:** tabla de tipos de entrenamiento por persona.
- **Historial:** entrenos agrupados por día; se pueden editar o borrar.

## Datos

Todo se guarda en un único archivo JSON dentro de un store privado de Vercel Blob
(`entrenos-datos`). Producción usa `entrenos.json`; local y preview usan
`dev/entrenos.json`, así las pruebas no tocan los datos reales.

Cada entreno guarda `id`, `person`, `type`, `date` (día del entreno) y `createdAt`
(momento en que se anotó). Las escrituras usan el ETag del archivo para que dos
personas puedan anotar a la vez sin pisarse. Ver `lib/store.ts`.

## Desarrollo

```sh
npm install
vercel link
vercel env pull .env.local
npm run dev
```

## Deploy

```sh
vercel --prod
```

Las personas y los tipos de entrenamiento están en `lib/data.ts`; las fotos, en `public/fotos`.
