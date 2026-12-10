# Seguridad del repositorio

El trabajo entra a `main` solo por un pull request. No se empuja directo a `main`. Cada persona trabaja en su propia rama, abre el PR y espera a que pasen los checks.

Los secretos viven en variables de entorno (`.env.local` en la máquina, variables de Vercel en los entornos). No se escriben en el código. El archivo `.env.example` lista los nombres con valores de ejemplo. Nunca se sube un `.env`, `.env.local` ni cualquier `.env.*` que no sea `.env.example`.

La anon key de Supabase y las variables `NEXT_PUBLIC_*` son públicas por diseño (el navegador las recibe), pero también salen del entorno, no del código. La `service_role` no va en el cliente ni en el repositorio.

## Checks

Corren en cada pull request hacia `main` y en cada push a `main`. El workflow se llama `security`. En GitHub el estado se ve como `security / <job>`.

### `npm-audit`

Instala con `npm ci` y corre `npm audit --audit-level=high` en la app raíz (la que se despliega en Vercel). Falla si hay vulnerabilidades altas o críticas, de producción o de desarrollo.

Cómo corregirlo: actualiza la dependencia que indica el informe (`npm audit` muestra el paquete y la versión que lo arregla). Si el arreglo es un salto mayor, revísalo en una rama antes de mezclar. No uses `--force` a ciegas.

ANTY y App Bitácora tienen su propio `package-lock.json`. Dependabot les abre PRs semanales, pero este job no los bloquea: son apps aparte. Si `npm audit` falla ahí, se corrige en su propio PR.

### `framework-version`

Compara Next.js, React y React DOM instalados en el lockfile de la app raíz con el último parche estable de la misma versión mayor. Falla solo si esa versión más nueva corrige un aviso de seguridad (base OSV) que todavía afecta a la versión instalada. Si el paquete solo está viejo y no hay aviso, el job avisa y sigue en verde: un parche sin advisory no debe romper el merge.

Cómo corregirlo: sube el paquete al parche que indica el log, dentro de la misma major, y actualiza `package-lock.json`.

### `secret-scan`

Gitleaks revisa los archivos del PR (el árbol que se mezclaría), no el historial completo. Así un secreto viejo que ya no está en el código no bloquea todos los PR. Falla si el código propuesto tiene una clave, un token o una contraseña en un literal.

Cómo corregirlo: quita el valor del archivo, léelo con `process.env.NOMBRE` y agrega el nombre a `.env.example` con un marcador. Si el valor ya se publicó, rótalo en el servicio (SAP, Supabase, Vercel) y pon el nuevo valor solo en el entorno. No reescribas el historial de git para esconderlo.

### `env-files`

Falla si el PR versiona cualquier archivo cuyo nombre es `.env` o empieza por `.env.`, salvo `.env.example`.

Cómo corregirlo: `git rm --cached` sobre ese archivo, confirma que `.gitignore` lo ignora y haz un commit. El archivo puede seguir en tu máquina.

## Si un check falla

El PR no se mezcla hasta que el check quede en verde. Lee el log del job: dice el paquete, el archivo o el aviso. Corrige en tu rama y vuelve a empujar. No desactives el check para poder mezclar.
