"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";

export function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider
      // `class` drives this app's own `.dark` tokens; `data-theme` drives the
      // design system's (src/ds), which reads data-theme="light|dark".
      attribute={["class", "data-theme"]}
      // Light is the site's face (Owen, 2026-11-08). The toggle still offers
      // dark and system.
      defaultTheme="light"
      enableSystem={true}
      disableTransitionOnChange
      // Our own key: localhost:3000 is shared with other local projects, and a
      // generic `theme` one of them wrote used to flip this app's mode.
      storageKey="e-embassy-theme"
      {...props}
    >
      {children}
    </NextThemesProvider>
  );
}
