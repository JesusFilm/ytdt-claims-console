"use client"

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useLayoutEffect,
  ReactNode,
} from "react"

import { getCurrentUser, setToken } from "@/utils/auth"

interface User {
  id: string
  email: string
  name: string
  picture: string
}

interface AuthContextType {
  user: User | null
  loading: boolean
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  // Finish the OAuth handoff before monitoring starts in a passive effect.
  useLayoutEffect(() => {
    const url = new URL(window.location.href)
    const token = url.searchParams.get("token")

    if (token === null) return

    url.searchParams.delete("token")
    window.history.replaceState(window.history.state, "", url.href)
    if (token) setToken(token)
  }, [])

  useEffect(() => {
    // Load current user
    getCurrentUser().then((user) => {
      setUser(user)
      setLoading(false)
    })
  }, [])

  return (
    <AuthContext.Provider value={{ user, loading }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error("useAuth must be used within AuthProvider")
  }
  return context
}
