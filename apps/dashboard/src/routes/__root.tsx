import type { QueryClient } from "@tanstack/react-query"
import { QueryClientProvider } from "@tanstack/react-query"
import { ReactQueryDevtools } from "@tanstack/react-query-devtools"
import { createRootRouteWithContext, HeadContent, Outlet, Scripts } from "@tanstack/react-router"
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools"
import type { PointerEvent } from "react"
import { Toaster } from "sonner"
import { useTheme } from "@/hooks/useTheme"
import appCss from "@/index.css?url"
import { THEME_INIT_SCRIPT } from "@/lib/theme"
import LazyMotionProvider from "@/providers/LazyMotionProvider"

interface RouterContext {
  queryClient: QueryClient
}

export const Route = createRootRouteWithContext<RouterContext>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1.0" },
      { title: "Dashboard | TaxDOM" },
    ],
    links: [{ rel: "stylesheet", href: appCss }],
  }),
  component: RootDocument,
  notFoundComponent: () => (
    <div
      style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh" }}
    >
      <div style={{ textAlign: "center" }}>
        <h1>404</h1>
        <p>Page introuvable</p>
        <a href="/">Retour à l'accueil</a>
      </div>
    </div>
  ),
})

/** An open drawer would take a click on a toast for one outside of it, and close. */
const hideFromDrawers = (e: PointerEvent) => e.nativeEvent.stopImmediatePropagation()

function RootDocument() {
  const { queryClient } = Route.useRouteContext()
  const { resolvedTheme } = useTheme()

  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: inline theme script must run before first paint */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <HeadContent />
      </head>
      <body>
        <LazyMotionProvider>
          <QueryClientProvider client={queryClient}>
            <Outlet />
            <div onPointerDown={hideFromDrawers}>
              <Toaster
                theme={resolvedTheme}
                // Out of the way of the buttons at the bottom of the drawers
                position="top-center"
                richColors
                closeButton
                // An open drawer disables pointer events on <body>, and clicks would go through toasts
                style={{ pointerEvents: "auto" }}
              />
            </div>
            {import.meta.env.DEV && (
              <>
                {/* Between the account of the sidebar and the buttons of a drawer */}
                <TanStackRouterDevtools toggleButtonProps={{ style: { left: "18rem" } }} />
                <ReactQueryDevtools />
              </>
            )}
          </QueryClientProvider>
        </LazyMotionProvider>
        <Scripts />
      </body>
    </html>
  )
}
