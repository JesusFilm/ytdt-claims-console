"use client"

import { useEffect } from "react"

import { datadogRum } from "@datadog/browser-rum"

import { env } from "@/env"

import type { RumEvent } from "@datadog/browser-rum"

let isInitialized = false

function withoutSessionQuery(url: string) {
  const start = url.indexOf("?")
  if (start === -1) return url

  const params = new URLSearchParams(url.slice(start + 1).split("#", 1)[0])
  return params.has("token") ? url.slice(0, start) : url
}

// Buffered browser performance entries can retain the original navigation URL.
function filterEventUrls(event: RumEvent) {
  event.view.url = withoutSessionQuery(event.view.url)
  if (event.view.referrer) {
    event.view.referrer = withoutSessionQuery(event.view.referrer)
  }
  if (event.type === "view") {
    const lcp = event.view.performance?.lcp
    if (lcp?.resource_url) {
      lcp.resource_url = withoutSessionQuery(lcp.resource_url)
    }
  }
  if (event.type === "resource") {
    event.resource.url = withoutSessionQuery(event.resource.url)
  }
  if (event.type === "error" && event.error.resource) {
    event.error.resource.url = withoutSessionQuery(event.error.resource.url)
  }
  if (event.type === "long_task") {
    for (const script of event.long_task.scripts ?? []) {
      if (script.source_url) {
        script.source_url = withoutSessionQuery(script.source_url)
      }
      if (script.invoker) script.invoker = withoutSessionQuery(script.invoker)
    }
  }
  return true
}

export function DatadogRUM() {
  useEffect(() => {
    // Session replay reads the current address independently of beforeSend.
    if (
      isInitialized ||
      new URLSearchParams(window.location.search).has("token")
    ) {
      return
    }

    const applicationId = env.NEXT_PUBLIC_DATADOG_APPLICATION_ID
    const clientToken = env.NEXT_PUBLIC_DATADOG_CLIENT_TOKEN

    if (!applicationId || !clientToken) {
      return
    }

    datadogRum.init({
      applicationId,
      clientToken,
      site: env.NEXT_PUBLIC_DATADOG_SITE || "datadoghq.com",
      service: env.NEXT_PUBLIC_DATADOG_SERVICE || "ytdt-claims-console",
      env: env.NEXT_PUBLIC_DATADOG_ENV || "production",
      version: env.NEXT_PUBLIC_DATADOG_VERSION,
      sessionSampleRate: env.NEXT_PUBLIC_DATADOG_SESSION_SAMPLE_RATE ?? 20,
      sessionReplaySampleRate: env.NEXT_PUBLIC_DATADOG_REPLAY_SAMPLE_RATE ?? 10,
      trackUserInteractions: true,
      trackResources: true,
      trackLongTasks: true,
      defaultPrivacyLevel: "mask-user-input",
      beforeSend: filterEventUrls,
    })

    datadogRum.startSessionReplayRecording()
    isInitialized = true
  }, [])

  return null
}
