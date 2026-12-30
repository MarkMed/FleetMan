## Error en Workflow azure-container-deploy.yml

#19 [builder 12/14] RUN pnpm --filter @packages/persistence build
#19 0.469 
#19 0.469 > @packages/persistence@0.0.0 build /app/packages/persistence
#19 0.469 > tsc --build tsconfig.json && tsup src/index.ts --format esm,cjs
#19 0.469 
#19 4.121 src/repositories/machine.repository.ts(333,13): error TS2741: Property 'executedById' is missing in type '*** date: Date; result: "approved" | "disapproved" | "notInitiated"; quickCheckItems: *** name: string; result: "approved" | "disapproved" | "omitted"; description?: string | undefined; ***[]; observations?: string | undefined; ***' but required in type 'IQuickCheckRecord'.
#19 4.157 /app/packages/persistence:
#19 4.157  ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL  @packages/persistence@0.0.0 build: `tsc --build tsconfig.json && tsup src/index.ts --format esm,cjs`
#19 4.157 Exit status 1
#19 ERROR: process "/bin/sh -c pnpm --filter @packages/persistence build" did not complete successfully: exit code: 1
------
 > [builder 12/14] RUN pnpm --filter @packages/persistence build:
0.469 
0.469 > @packages/persistence@0.0.0 build /app/packages/persistence
0.469 > tsc --build tsconfig.json && tsup src/index.ts --format esm,cjs
0.469 
4.121 src/repositories/machine.repository.ts(333,13): error TS2741: Property 'executedById' is missing in type '*** date: Date; result: "approved" | "disapproved" | "notInitiated"; quickCheckItems: *** name: string; result: "approved" | "disapproved" | "omitted"; description?: string | undefined; ***[]; observations?: string | undefined; ***' but required in type 'IQuickCheckRecord'.
4.157 /app/packages/persistence:
4.157  ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL  @packages/persistence@0.0.0 build: `tsc --build tsconfig.json && tsup src/index.ts --format esm,cjs`
4.157 Exit status 1
------
Dockerfile:40
--------------------
  38 |     RUN pnpm --filter @packages/domain build
  39 |     RUN pnpm --filter @packages/contracts build
  40 | >>> RUN pnpm --filter @packages/persistence build
  41 |     RUN pnpm --filter @packages/infra build
  42 |     
--------------------
ERROR: failed to build: failed to solve: process "/bin/sh -c pnpm --filter @packages/persistence build" did not complete successfully: exit code: 1
Error: buildx failed with: ERROR: failed to build: failed to solve: process "/bin/sh -c pnpm --filter @packages/persistence build" did not complete successfully: exit code: 1

## Error en Workflow azure-static-web-apps-gentle-meadow-0e3923810.yml

Run echo "Checking for pnpm-lock.yaml in repository root"
Checking for pnpm-lock.yaml in repository root
pnpm-lock.yaml found — running 'pnpm install --frozen-lockfile'
! Corepack is about to download https://registry.npmjs.org/pnpm/-/pnpm-9.0.0.tgz
Scope: all 8 workspace projects
 ERR_PNPM_OUTDATED_LOCKFILE  Cannot install with "frozen-lockfile" because pnpm-lock.yaml is not up to date with apps/frontend/package.json

Note that in CI environments this setting is true by default. If you still need to run install in such cases, use "pnpm install --no-frozen-lockfile"

    Failure reason:
    specifiers in the lockfile ({"@packages/contracts":"workspace:*","@packages/shared":"workspace:*","@radix-ui/react-accordion":"^1.1.2","@radix-ui/react-alert-dialog":"^1.0.5","@radix-ui/react-aspect-ratio":"^1.0.3","@radix-ui/react-avatar":"^1.0.4","@radix-ui/react-checkbox":"^1.0.4","@radix-ui/react-collapsible":"^1.0.3","@radix-ui/react-dialog":"^1.0.5","@radix-ui/react-dropdown-menu":"^2.0.6","@radix-ui/react-hover-card":"^1.0.7","@radix-ui/react-label":"^2.0.2","@radix-ui/react-menubar":"^1.0.4","@radix-ui/react-navigation-menu":"^1.1.4","@radix-ui/react-popover":"^1.0.7","@radix-ui/react-progress":"^1.0.3","@radix-ui/react-radio-group":"^1.1.3","@radix-ui/react-scroll-area":"^1.0.5","@radix-ui/react-select":"^2.2.6","@radix-ui/react-separator":"^1.0.3","@radix-ui/react-slot":"^1.0.2","@radix-ui/react-switch":"^1.0.3","@radix-ui/react-tabs":"^1.0.4","@radix-ui/react-toast":"^1.1.5","@radix-ui/react-toggle":"^1.0.3","@radix-ui/react-toggle-group":"^1.0.4","@radix-ui/react-tooltip":"^1.0.7","@tanstack/react-query":"^5.51.23","@tanstack/react-query-devtools":"^5.51.23","class-variance-authority":"^0.7.0","clsx":"^2.1.1","i18next":"^23.14.0","i18next-browser-languagedetector":"^8.0.0","lucide-react":"^0.427.0","react":"^18.3.1","react-dom":"^18.3.1","react-hook-form":"^7.66.0","react-i18next":"^15.0.1","react-router-dom":"^6.26.1","sonner":"^1.5.0","tailwind-merge":"^2.5.2","tailwindcss-animate":"^1.0.7","zod":"^3.23.0","zustand":"^4.5.4","@hookform/resolvers":"^3.10.0","@types/node":"^22.5.0","@types/react":"^18.3.4","@types/react-dom":"^18.3.0","@vitejs/plugin-react":"^4.3.1","autoprefixer":"^10.4.20","eslint":"^9.9.0","eslint-plugin-react-hooks":"^5.1.0-rc.0","eslint-plugin-react-refresh":"^0.4.9","postcss":"^8.4.41","tailwindcss":"^3.4.10","typescript":"^5.6.0","vite":"^5.4.0","vite-plugin-pwa":"^0.20.1"}) don't match specs in package.json ({"@hookform/resolvers":"^3.10.0","@types/node":"^22.5.0","@types/react":"^18.3.4","@types/react-dom":"^18.3.0","@vitejs/plugin-react":"^4.3.1","autoprefixer":"^10.4.20","eslint":"^9.9.0","eslint-plugin-react-hooks":"^5.1.0-rc.0","eslint-plugin-react-refresh":"^0.4.9","postcss":"^8.4.41","tailwindcss":"^3.4.10","typescript":"^5.6.0","vite":"^5.4.0","vite-plugin-pwa":"^0.20.1","@packages/contracts":"workspace:*","@packages/shared":"workspace:*","@packages/domain":"workspace:*","@radix-ui/react-accordion":"^1.1.2","@radix-ui/react-alert-dialog":"^1.0.5","@radix-ui/react-aspect-ratio":"^1.0.3","@radix-ui/react-avatar":"^1.0.4","@radix-ui/react-checkbox":"^1.0.4","@radix-ui/react-collapsible":"^1.0.3","@radix-ui/react-dialog":"^1.0.5","@radix-ui/react-dropdown-menu":"^2.0.6","@radix-ui/react-hover-card":"^1.0.7","@radix-ui/react-label":"^2.0.2","@radix-ui/react-menubar":"^1.0.4","@radix-ui/react-navigation-menu":"^1.1.4","@radix-ui/react-popover":"^1.0.7","@radix-ui/react-progress":"^1.0.3","@radix-ui/react-radio-group":"^1.1.3","@radix-ui/react-scroll-area":"^1.0.5","@radix-ui/react-select":"^2.2.6","@radix-ui/react-separator":"^1.0.3","@radix-ui/react-slot":"^1.0.2","@radix-ui/react-switch":"^1.0.3","@radix-ui/react-tabs":"^1.0.4","@radix-ui/react-toast":"^1.1.5","@radix-ui/react-toggle":"^1.0.3","@radix-ui/react-toggle-group":"^1.0.4","@radix-ui/react-tooltip":"^1.0.7","@tanstack/react-query":"^5.51.23","@tanstack/react-query-devtools":"^5.51.23","class-variance-authority":"^0.7.0","clsx":"^2.1.1","i18next":"^23.14.0","i18next-browser-languagedetector":"^8.0.0","lucide-react":"^0.427.0","react":"^18.3.1","react-dom":"^18.3.1","react-hook-form":"^7.66.0","react-i18next":"^15.0.1","react-router-dom":"^6.26.1","sonner":"^1.5.0","tailwind-merge":"^2.5.2","tailwindcss-animate":"^1.0.7","zod":"^3.23.0","zustand":"^4.5.4"})
Error: Process completed with exit code 1.