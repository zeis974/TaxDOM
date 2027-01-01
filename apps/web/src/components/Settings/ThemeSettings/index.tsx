"use client"

import { useTheme } from "@wrksz/themes/client"
import DarkModeThemeIcon from "./ThemeIcons/DarkModeThemeIcon"
import LightModeThemeIcon from "./ThemeIcons/LightModeThemeIcon"
import SystemModeThemeIcon from "./ThemeIcons/SystemModeThemeIcon"
import { Container, ThemeButton, ThemeContainer } from "./ThemeSettings.styled"

const themes = [
  { name: "system", label: "Système", illustration: <SystemModeThemeIcon /> },
  { name: "light", label: "Clair", illustration: <LightModeThemeIcon /> },
  { name: "dark", label: "Sombre", illustration: <DarkModeThemeIcon /> },
] as const

export default function ThemeSettings() {
  const { setTheme, theme } = useTheme()

  return (
    <Container>
      <div>
        <h3>Thème de l&apos;interface</h3>
        <p>« Système » suit le réglage de votre appareil.</p>
      </div>
      <ThemeContainer>
        {themes.map(({ illustration, label, name }) => (
          <ThemeButton
            key={name}
            type="button"
            aria-pressed={theme === name}
            onClick={() => setTheme(name)}
          >
            {illustration}
            {label}
          </ThemeButton>
        ))}
      </ThemeContainer>
    </Container>
  )
}
