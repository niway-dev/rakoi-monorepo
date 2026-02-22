import posthog from "posthog-js";

const PREFIX = "raiko-web:";

export function track(event: string, properties?: Record<string, unknown>) {
  posthog.capture(`${PREFIX}${event}`, properties);
}

export function identify(userId: string, traits?: Record<string, unknown>) {
  posthog.identify(userId, traits);
}

export function reset() {
  posthog.reset();
}

export function captureException(error: unknown, additionalProperties?: Record<string, unknown>) {
  posthog.captureException(error, { ...additionalProperties, app: PREFIX.slice(0, -1) });
}
