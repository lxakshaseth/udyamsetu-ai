"use client";

import { Mic, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type RecordingState = "idle" | "recording" | "stopped" | "denied";

export function VoiceRecorder({ onTranscript }: { onTranscript?: (text: string) => void }) {
  const [state, setState] = useState<RecordingState>("idle");
  const [duration, setDuration] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
    stream.current?.getTracks().forEach((track) => track.stop());
  }, []);

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setState("denied");
      return;
    }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
      recorder.current = new MediaRecorder(stream.current);
      recorder.current.start();
      setDuration(0);
      setState("recording");
      timer.current = setInterval(() => setDuration((value) => value + 1), 1000);
    } catch {
      setState("denied");
    }
  }

  function stop() {
    recorder.current?.stop();
    if (timer.current) clearInterval(timer.current);
    stream.current?.getTracks().forEach((track) => track.stop());
    setState("stopped");
  }

  if (state === "denied") {
    return <div className="voice-unavailable" role="status">Microphone unavailable. Continue by typing.<button className="button secondary small" onClick={() => setState("idle")}>Retry</button></div>;
  }
  if (state === "stopped") {
    return <div className="voice-preview" role="status">Recording stopped · {duration}s<button className="button secondary small" onClick={start}>Record again</button><button className="button primary small" onClick={() => onTranscript?.("Pehle ek site thi, ab do hain.")}>Use demo transcript</button></div>;
  }
  return (
    <button className={state === "recording" ? "mic-button recording" : "mic-button"} aria-label={state === "recording" ? "Stop recording" : "Start voice input"} onClick={state === "recording" ? stop : start}>
      {state === "recording" ? <Square size={16} /> : <Mic size={19} />}
      {state === "recording" && <span>{duration}s</span>}
    </button>
  );
}
