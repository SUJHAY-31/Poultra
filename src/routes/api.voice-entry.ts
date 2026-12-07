import { createFileRoute } from "@tanstack/react-router";
import { transcribeVoice } from "@/lib/voice-transcription.server";

export const Route = createFileRoute("/api/voice-entry")({
  server: { handlers: { POST: ({ request }) => transcribeVoice(request) } },
});
