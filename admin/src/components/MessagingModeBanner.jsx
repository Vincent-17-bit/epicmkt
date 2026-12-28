import { useQuery } from "@tanstack/react-query";
import { api } from "../api/index.js";

// Says which messaging mode the server is really in. In "mock" mode nothing is sent: SMS and email are recorded as
// "simulated", and a small "Test mode" badge in the page head says so (press it for the reason). `showLive` adds a
// quiet "Live" note instead, for the message log. If the mode cannot be read it renders nothing rather than guess.
export default function MessagingModeBanner({ showLive = false }) {
  const { data } = useQuery({
    queryKey: ["admin-messaging-mode"],
    queryFn: () => api.getMessagingMode(),
    staleTime: 5 * 60_000,
    refetchInterval: 5 * 60_000,
    retry: false,
  });
  if (showLive) {
    return data?.mode === "live" ? <p className="muted" role="status" data-testid="messaging-mode"><span className="status-pill status-pill--healthy">Live</span> Messages are sent for real.</p> : null;
  }
  if (data?.mode !== "mock") return null;
  return (
    <details className="mode-badge" data-testid="messaging-mode">
      <summary>Test mode</summary>
      <p>Messaging is in test mode. SMS and email are not being sent. They are recorded as &ldquo;simulated&rdquo;.</p>
    </details>
  );
}
