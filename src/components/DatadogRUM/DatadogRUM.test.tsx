import { StrictMode } from "react"

import { render } from "@testing-library/react"

import { getCurrentUser, setToken } from "@/utils/auth"

import type { RumEvent, RumInitConfiguration } from "@datadog/browser-rum"

const rum = vi.hoisted(() => ({
  init: vi.fn<(config: RumInitConfiguration) => string>(
    () => window.location.href
  ),
  startSessionReplayRecording: vi.fn(() => window.location.href),
}))

vi.mock("@datadog/browser-rum", () => ({ datadogRum: rum }))
vi.mock("@/env", () => ({
  env: {
    NEXT_PUBLIC_DATADOG_APPLICATION_ID: "test-app",
    NEXT_PUBLIC_DATADOG_CLIENT_TOKEN: "test-client",
  },
}))
vi.mock("@/utils/auth", () => ({
  // Keep auth pending so the tests exercise startup before the request completes.
  getCurrentUser: vi.fn(() => new Promise(() => {})),
  setToken: vi.fn(),
}))

async function renderConsole(strict = false) {
  const { AuthProvider } = await import("@/contexts/AuthContext")
  const { DatadogRUM } = await import(".")
  const consoleApp = (
    <AuthProvider>
      <DatadogRUM />
    </AuthProvider>
  )
  render(strict ? <StrictMode>{consoleApp}</StrictMode> : consoleApp)
}

describe("DatadogRUM", () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    window.history.replaceState(null, "", "/")
  })

  it("finishes the sign-in handoff before starting monitoring and replay", async () => {
    window.history.replaceState(
      { page: 1 },
      "",
      "/?run=42&token=first&token=second#history"
    )
    await renderConsole(true)

    expect(setToken).toHaveBeenCalledExactlyOnceWith("first")
    expect(setToken).toHaveBeenCalledBefore(vi.mocked(getCurrentUser))
    expect(setToken).toHaveBeenCalledBefore(rum.init)
    expect(rum.init).toHaveBeenCalledTimes(1)
    const cleanUrl = `${window.location.origin}/?run=42#history`
    expect(rum.init).toHaveReturnedWith(cleanUrl)
    expect(window.history.state).toEqual({ page: 1 })
    expect(rum.startSessionReplayRecording).toHaveBeenCalledTimes(1)
    expect(rum.startSessionReplayRecording).toHaveReturnedWith(cleanUrl)
  })

  it("starts monitoring on shared links without waiting for the user request", async () => {
    window.history.replaceState(null, "", "/?run=42#history")
    const original = window.location.href
    await renderConsole()
    expect(setToken).not.toHaveBeenCalled()
    expect(rum.init).toHaveReturnedWith(original)
  })

  it("clears an empty callback parameter without replacing the stored session", async () => {
    window.history.replaceState(null, "", "/?token=&token=second")
    await renderConsole()
    expect(setToken).not.toHaveBeenCalled()
    expect(rum.init).toHaveReturnedWith(`${window.location.origin}/`)
  })

  it("keeps monitoring and replay off if the callback URL remains", async () => {
    window.history.replaceState(null, "", "/?token=sample")
    vi.spyOn(window.history, "replaceState").mockImplementation(() => {})
    await renderConsole()
    expect(getCurrentUser).toHaveBeenCalled()
    expect(rum.init).not.toHaveBeenCalled()
    expect(rum.startSessionReplayRecording).not.toHaveBeenCalled()
  })

  it("filters callback URLs retained in monitoring events", async () => {
    await renderConsole()
    const { beforeSend } = rum.init.mock.calls[0][0]
    const url = "https://example.test/?run=42&%74oken=sample#history"
    const events = [
      {
        type: "view",
        view: {
          url,
          referrer: url,
          performance: { lcp: { resource_url: url } },
        },
      },
      { type: "resource", view: { url }, resource: { url } },
      { type: "error", view: { url }, error: { resource: { url } } },
      {
        type: "long_task",
        view: { url },
        long_task: { scripts: [{ source_url: url, invoker: url }] },
      },
    ]
    for (const event of events) {
      expect(beforeSend?.(event as RumEvent, {})).toBe(true)
      expect(event.view.url).toBe("https://example.test/")
      expect(JSON.stringify(event)).not.toContain("sample")
    }
    const shared = "https://example.test/?run=42#history"
    const event = { type: "view", view: { url: shared } } as RumEvent
    expect(beforeSend?.(event, {})).toBe(true)
    expect(event.view.url).toBe(shared)
  })
})
