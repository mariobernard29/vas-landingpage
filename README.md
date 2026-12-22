# Vanguard Aero Services — sitio web

Astro 7 + React 19 + Tailwind CSS 4. Sitio estático bilingüe: español (`/`) e inglés (`/en/`).

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # genera dist/
npm run preview
```

## Dónde editar

- **Textos ES/EN:** `src/i18n/es.ts` y `src/i18n/en.ts` (misma estructura; TypeScript avisa si falta algo).
- **Datos de contacto:** `src/config.ts`.
- **Secciones y maquetación:** `src/components/Home.astro` (hero, acceso a cotizar, servicios, un solo socio, AOG, permisos, destinos, nosotros + red, contacto).
- **Header / footer:** `src/components/Header.astro`, `src/components/Footer.astro`.
- **Globo animado:** `src/components/GlobeNetwork.tsx` (globe.gl + three.js, carga diferida al hacer scroll).
- **Colores y tipografía:** `src/styles/global.css` (Inter; charcoal, blanco roto, gris acero, azul noche y el azul de marca como acento).
- **Fotos:** ver `IMAGENES.md`.

## Página de cotización (`/cotizar/` y `/en/quote/`)

- `src/components/QuoteFlow.tsx`: los tres pasos y el envío. `src/components/QuoteGlobe.tsx`: globo, ruta y jet animado.
- Al enviar, los datos van a la función `solicitud-web` de Supabase (código en `vanguard-crm/supabase/functions/solicitud-web`; dirección en `src/config.ts`). La solicitud aparece en el CRM y en la app móvil, con aviso. Si el envío falla, se ofrece WhatsApp o correo con el mensaje ya escrito.
- `?servicio=N` deja marcado un servicio (posición en `serviceTypes`).
- Aeropuertos del buscador: `public/data/airports.json`, generado con `node scripts/airports.mjs` desde los datos del CRM.
