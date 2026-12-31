import { useNavigate } from "@tanstack/react-router"
import { useId, useState } from "react"
import { toast } from "sonner"
import Choice from "@/components/Forms/Choice"
import { LogoutIcon } from "@/components/Icons"
import { MoreIcon } from "@/components/shared/icons"
import { useTheme } from "@/hooks/useTheme"
import { authClient } from "@/lib/auth-client"
import { THEMES, type Theme } from "@/lib/theme"
import { Avatar, Identity, LogoutButton, Menu, User, UserButton } from "./UserMenu.styled"

export interface SidebarUser {
  email: string
  image?: string | null
  name?: string | null
}

const THEME_LABELS: Record<Theme, string> = { system: "Auto", light: "Clair", dark: "Sombre" }

const themeOptions = THEMES.map((value) => ({ value, label: THEME_LABELS[value] }))

function getInitials({ name, email }: SidebarUser) {
  if (name?.trim()) {
    const [first = "", second = ""] = name.trim().split(/\s+/)
    return (first[0] ?? "") + (second[0] ?? "")
  }
  return (email[0] ?? "?").toUpperCase()
}

function UserAvatar({ user }: { user: SidebarUser }) {
  const [isBroken, setIsBroken] = useState(false)

  return (
    <Avatar aria-hidden="true">
      {user.image && !isBroken ? (
        <img
          src={user.image}
          alt=""
          // Google turns down pictures asked for from another site
          referrerPolicy="no-referrer"
          // A picture that failed before hydration never calls `onError`
          ref={(img) => {
            if (img?.complete && img.naturalWidth === 0) setIsBroken(true)
          }}
          onError={() => setIsBroken(true)}
        />
      ) : (
        getInitials(user)
      )}
    </Avatar>
  )
}

function UserIdentity({ user }: { user: SidebarUser }) {
  return (
    <Identity>
      <strong>{user.name || user.email}</strong>
      {user.name ? <span>{user.email}</span> : null}
    </Identity>
  )
}

/** Account at the bottom of the sidebar, opening the theme and the logout. */
export default function UserMenu({ user }: { user: SidebarUser }) {
  const menuId = useId()
  const navigate = useNavigate()
  const { theme, setTheme } = useTheme()
  const [isPending, setIsPending] = useState(false)

  const handleLogout = async () => {
    setIsPending(true)
    const { error } = await authClient
      .signOut({ fetchOptions: { onSuccess: () => navigate({ to: "/login" }) } })
      .catch((error: unknown) => ({ error }))
    if (error) toast.error("La déconnexion a échoué, réessayez dans quelques instants.")
    setIsPending(false)
  }

  return (
    <User>
      <UserButton
        type="button"
        popoverTarget={menuId}
        aria-label={`Compte de ${user.name || user.email}`}
      >
        <UserAvatar user={user} />
        <UserIdentity user={user} />
        <MoreIcon />
      </UserButton>
      <Menu id={menuId} popover="auto" role="group" aria-label="Compte">
        <UserIdentity user={user} />
        <Choice label="Thème" value={theme} options={themeOptions} onChange={setTheme} />
        <LogoutButton type="button" onClick={handleLogout} disabled={isPending}>
          <LogoutIcon />
          Déconnexion
        </LogoutButton>
      </Menu>
    </User>
  )
}
