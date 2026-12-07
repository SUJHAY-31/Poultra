import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Fields } from "@/lib/smart-entry";
import { supabase } from "@/integrations/supabase/client";
import { parseVoiceEntry } from "@/lib/voice-entry";

type Recording = { recorder: MediaRecorder; stream: MediaStream; timer: ReturnType<typeof setTimeout> };

export function SmartEntryVoice({ t, onApply }: {
  t: (english: string, tamil: string) => string;
  onApply: (values: Fields) => void;
}) {
  const [transcript, setTranscript] = useState("");
  const [phase, setPhase] = useState<"idle" | "opening" | "recording" | "transcribing">("idle");
  const listening = phase === "recording";
  const [message, setMessage] = useState("");
  const active = useRef<Recording | null>(null);
  const lifetime = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => {
      controller.abort();
      const capture = active.current;
      if (!capture) return;
      active.current = null;
      clearTimeout(capture.timer);
      capture.stream.getTracks().forEach(track => track.stop());
    };
  }, []);

  async function dictate() {
    if (active.current) {
      const { recorder } = active.current;
      if (recorder.state === "recording") recorder.stop();
      return;
    }
    const signal = lifetime.current?.signal;
    if (!signal || phase !== "idle") return;
    const format = typeof MediaRecorder !== "undefined"
      ? ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find(type => MediaRecorder.isTypeSupported(type))
      : undefined;
    if (!navigator.mediaDevices?.getUserMedia || !format) {
      setMessage(t("Microphone recording needs a supported browser on HTTPS or localhost. You can type the transcript below.",
        "குரல் பதிவுக்கு HTTPS அல்லது localhost மற்றும் ஆதரிக்கும் உலாவி தேவை. உரையைக் கீழே தட்டச்சு செய்யலாம்."));
      return;
    }
    setPhase("opening");
    setMessage("");
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (signal.aborted) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      const recorder = new MediaRecorder(stream, { mimeType: format });
      const chunks: Blob[] = [];
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = async () => {
        const capture = active.current;
        if (capture?.recorder !== recorder) return;
        active.current = null;
        clearTimeout(capture.timer);
        capture.stream.getTracks().forEach(track => track.stop());
        if (signal.aborted) return;
        setPhase("transcribing");
        try {
          const audio = new Blob(chunks, { type: format });
          if (!audio.size) throw new Error("empty");
          const { data: { session } } = await supabase.auth.getSession();
          if (!session) throw new Error("session");
          const response = await fetch("/api/voice-entry", {
            method: "POST", headers: { Authorization: `Bearer ${session.access_token}` },
            body: audio, signal,
          });
          if (!response.ok) {
            const error = await response.json().catch(() => null) as { code?: string } | null;
            if (error?.code === "transcription_unavailable") {
              if (!signal.aborted) setMessage(t(
                "Microphone recording worked. The transcription service is unavailable. You can type your entry below.",
                "குரல் பதிவு வெற்றியடைந்தது. உரைமாற்றச் சேவை கிடைக்கவில்லை. கீழே தட்டச்சு செய்யலாம்.",
              ));
              return;
            }
            throw new Error("transcription");
          }
          const { transcript: speech } = await response.json() as { transcript: string };
          if (signal.aborted) return;
          if (speech) setTranscript(previous => previous.trim() ? `${previous.trim()}, ${speech}` : speech);
          else setMessage(t("No clear speech was heard. Try again or type your entry.",
            "தெளிவான பேச்சு கேட்கவில்லை. மீண்டும் முயலவும் அல்லது தட்டச்சு செய்யவும்."));
        } catch {
          if (!signal.aborted) setMessage(t("Could not transcribe the recording. Try again or type your entry.",
            "குரல் பதிவை உரையாக மாற்ற முடியவில்லை. மீண்டும் முயலவும் அல்லது தட்டச்சு செய்யவும்."));
        } finally {
          if (!signal.aborted) setPhase("idle");
        }
      };
      recorder.onerror = () => {
        const capture = active.current;
        if (capture?.recorder !== recorder) return;
        active.current = null;
        clearTimeout(capture.timer);
        capture.stream.getTracks().forEach(track => track.stop());
        setPhase("idle");
        setMessage(t("Recording failed. Try again or type your entry.", "குரல் பதிவு தோல்வியடைந்தது. மீண்டும் முயலவும் அல்லது தட்டச்சு செய்யவும்."));
      };
      recorder.start();
      const timer = setTimeout(() => { if (recorder.state === "recording") recorder.stop(); }, 30000);
      active.current = { recorder, stream, timer };
      setPhase("recording");
    } catch {
      stream?.getTracks().forEach(track => track.stop());
      if (signal.aborted) return;
      setPhase("idle");
      setMessage(t("Could not open the microphone. Check browser permission or type your entry.",
        "மைக்ரோஃபோனைத் திறக்க முடியவில்லை. உலாவி அனுமதியைச் சரிபார்க்கவும் அல்லது தட்டச்சு செய்யவும்."));
    }
  }

  function apply() {
    const { values, skipped } = parseVoiceEntry(transcript);
    if (!Object.keys(values).length) {
      setMessage(t("No clear measurements found. Say or type one measurement at a time, such as “feed 70 kg”.",
        "தெளிவான அளவுகள் இல்லை. “தீவனம் 70 கிலோ” போல் ஒவ்வொரு அளவாகச் சொல்லவும் அல்லது தட்டச்சு செய்யவும்."));
      return;
    }
    onApply(values);
    setMessage(skipped
      ? t("Clear measurements filled. Check the fields and enter any missing values.", "தெளிவான அளவுகள் நிரப்பப்பட்டன. புலங்களைச் சரிபார்த்து விடுபட்ட அளவுகளை உள்ளிடவும்.")
      : t("Measurements filled. Check the values before reviewing your entry.", "அளவுகள் நிரப்பப்பட்டன. பதிவை மதிப்பாய்வு செய்யும் முன் அளவுகளைச் சரிபார்க்கவும்."));
  }

  return <section className="space-y-3 rounded-xl border bg-muted/30 p-4">
    <h3 className="font-semibold">{t("Voice entry", "குரல் பதிவு")}</h3>
    <p className="text-sm text-muted-foreground">{t(
      "Speak in English, Tamil, or Thanglish. Try “70 kg feed” or “தண்ணி 80 லிட்டர்”. Record up to 30 seconds at a time.",
      "ஆங்கிலம், தமிழ் அல்லது தங்கிலீஷில் பேசலாம். “70 kg feed” அல்லது “தண்ணி 80 லிட்டர்” என முயலவும். ஒவ்வொரு முறையும் 30 விநாடி வரை பதிவு செய்யலாம்.",
    )}</p>
      <Button type="button" variant="outline" onClick={dictate} disabled={phase === "opening" || phase === "transcribing"}>
        {listening ? <Square aria-hidden="true" /> : <Mic aria-hidden="true" />}
        {listening ? t("Stop listening", "கேட்பதை நிறுத்து") : t("Start speaking", "பேசத் தொடங்கு")}
      </Button>
    <label className="grid gap-1 text-sm">{t("Transcript", "பேசிய உரை")}
      <textarea className="w-full rounded-lg border bg-background p-2" rows={3} value={transcript}
        onChange={event => setTranscript(event.target.value)} />
    </label>
    <Button type="button" variant="outline" disabled={!transcript.trim() || phase !== "idle"} onClick={apply}>
      {t("Fill measurements", "அளவுகளை நிரப்பு")}
    </Button>
    <p role="status" className="text-sm text-muted-foreground">{listening ? t("Listening…", "கேட்கிறது…") : phase === "transcribing" ? t("Transcribing…", "உரையாக மாற்றுகிறது…") : message}</p>
  </section>;
}
