"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  CalendarClock,
  Sparkles,
  FileText,
  X,
  Upload,
} from "lucide-react";
import { apiFetch, getToken, uploadMediaFile, safeHref } from "@/lib/api";
import { useStore } from "@/context/StoreContext";

interface BespokeDetail {
  id: string;
  request_number: string;
  occasion: string;
  preferred_fabric?: string | null;
  color_palette?: string | null;
  budget_range?: string | null;
  scheduled_call_at?: string | null;
  call_slot_label?: string | null;
  call_status: string;
  notes?: string | null;
  reference_images?: string[];
  status: string;
  customer?: {
    id: string;
    full_name: string;
    phone: string;
    email: string;
  };
}

interface ChatMessage {
  id: string;
  sender_id: string;
  sender_name: string;
  sender_role: string;
  content: string;
  created_at: string;
}

const MAX_REFERENCE_MEDIA = 6;
const VIDEO_EXT_RE = /\.(mp4|mov|webm)(\?.*)?$/i;

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

const ICE_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
};

export default function AtelierCallChatPage() {
  const params = useParams<{ requestId: string }>();
  const requestId = params?.requestId;
  const router = useRouter();
  const { user, loadingUser } = useStore();

  const [detail, setDetail] = useState<BespokeDetail | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [notesDraft, setNotesDraft] = useState("");
  const [referenceImages, setReferenceImages] = useState<string[]>([]);
  const [uploadingRefMedia, setUploadingRefMedia] = useState(false);
  const [notesSavedMsg, setNotesSavedMsg] = useState<string | null>(null);
  const [notesDrawerOpen, setNotesDrawerOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [peerCount, setPeerCount] = useState(1);

  // WebRTC state
  const [inVideoCall, setInVideoCall] = useState(false);
  const [remoteVideoActive, setRemoteVideoActive] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [incomingCallFrom, setIncomingCallFrom] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const cleanupMedia = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    setInVideoCall(false);
    setRemoteVideoActive(false);
    setMicMuted(false);
    setCamOff(false);
    setIncomingCallFrom(null);
  }, []);

  const ensurePeerConnection = useCallback(async () => {
    if (pcRef.current) return pcRef.current;

    const stream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true,
    });
    localStreamRef.current = stream;
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream;
    }

    const pc = new RTCPeerConnection(ICE_CONFIG);
    pcRef.current = pc;

    stream.getTracks().forEach((track) => pc.addTrack(track, stream));

    pc.ontrack = (event) => {
      const [remoteStream] = event.streams;
      if (remoteVideoRef.current && remoteStream) {
        remoteVideoRef.current.srcObject = remoteStream;
        setRemoteVideoActive(true);
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: "ice_candidate",
            candidate: event.candidate,
          })
        );
      }
    };

    return pc;
  }, []);

  const startVideoCall = async () => {
    setError(null);
    setInVideoCall(true);
    setIncomingCallFrom(null);
    try {
      const pc = await ensurePeerConnection();
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      wsRef.current?.send(
        JSON.stringify({
          type: "video_offer",
          sdp: offer,
        })
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? `Camera/Mic error: ${err.message}`
          : "Could not access camera or microphone"
      );
      cleanupMedia();
    }
  };

  const endVideoCall = () => {
    wsRef.current?.send(JSON.stringify({ type: "video_leave" }));
    cleanupMedia();
  };

  const toggleMic = () => {
    const tracks = localStreamRef.current?.getAudioTracks() || [];
    tracks.forEach((t) => {
      t.enabled = micMuted;
    });
    setMicMuted(!micMuted);
  };

  const toggleCam = () => {
    const tracks = localStreamRef.current?.getVideoTracks() || [];
    tracks.forEach((t) => {
      t.enabled = camOff;
    });
    setCamOff(!camOff);
  };

  useEffect(() => {
    if (!loadingUser && !user) {
      router.push(`/login?next=/calls/${requestId}`);
      return;
    }
    if (!user || !requestId) return;

    apiFetch<BespokeDetail>(`/bespoke/requests/${requestId}`)
      .then((d) => {
        setDetail(d);
        setNotesDraft(d.notes || "");
        setReferenceImages(d.reference_images || []);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Could not load consultation");
      });

    apiFetch<ChatMessage[]>(`/bespoke/requests/${requestId}/messages`)
      .then(setMessages)
      .catch(() => {});

    const token = getToken();
    const wsBase = API_BASE.replace(/^http/, "ws");
    const ws = new WebSocket(
      `${wsBase}/ws/calls/${requestId}?token=${encodeURIComponent(token || "")}`
    );
    wsRef.current = ws;

    ws.onopen = () => setWsConnected(true);
    ws.onclose = () => setWsConnected(false);

    ws.onmessage = async (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "chat" && data.message) {
          setMessages((prev) =>
            prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message]
          );
        } else if (data.type === "presence") {
          if (typeof data.peers === "number") setPeerCount(data.peers);
        } else if (data.type === "notes_updated") {
          setNotesDraft(data.notes || "");
          if (Array.isArray(data.reference_images)) {
            setReferenceImages(data.reference_images);
          }
          setNotesSavedMsg(`Updated by ${data.updated_by}`);
        } else if (data.type === "video_offer" && data.sdp) {
          setIncomingCallFrom(data.sender_name || "Participant");
          setInVideoCall(true);
          try {
            const pc = await ensurePeerConnection();
            await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            ws.send(JSON.stringify({ type: "video_answer", sdp: answer }));
          } catch (err: unknown) {
            setError(
              err instanceof Error
                ? `Video error: ${err.message}`
                : "Could not answer video call"
            );
          }
        } else if (data.type === "video_answer" && data.sdp && pcRef.current) {
          await pcRef.current.setRemoteDescription(
            new RTCSessionDescription(data.sdp)
          );
        } else if (
          data.type === "ice_candidate" &&
          data.candidate &&
          pcRef.current
        ) {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(data.candidate));
        } else if (data.type === "video_leave") {
          cleanupMedia();
        }
      } catch {
        // ignore malformed frames
      }
    };

    return () => {
      ws.close();
      cleanupMedia();
    };
  }, [user, loadingUser, requestId, router, ensurePeerConnection, cleanupMedia]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = input.trim();
    if (!content || !requestId) return;
    setInput("");

    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "chat", content }));
    } else {
      const saved = await apiFetch<ChatMessage>(
        `/bespoke/requests/${requestId}/messages`,
        {
          method: "POST",
          body: JSON.stringify({ content }),
        }
      );
      setMessages((prev) =>
        prev.some((m) => m.id === saved.id) ? prev : [...prev, saved]
      );
    }
  };

  const saveNotesAndMedia = async (nextNotes: string, nextMedia: string[]) => {
    if (!requestId) return;
    setNotesSavedMsg(null);
    await apiFetch(`/bespoke/requests/${requestId}/notes`, {
      method: "PATCH",
      body: JSON.stringify({
        notes: nextNotes,
        reference_images: nextMedia,
      }),
    });
    setNotesSavedMsg("Saved to commission brief");
  };

  const handleSaveNotes = async () => {
    await saveNotesAndMedia(notesDraft, referenceImages);
  };

  const handleReferenceMediaUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0 || !requestId) return;

    const remaining = MAX_REFERENCE_MEDIA - referenceImages.length;
    if (remaining <= 0) {
      setError(`Maximum ${MAX_REFERENCE_MEDIA} design photos or videos allowed.`);
      return;
    }

    const batch = files.slice(0, remaining);
    if (files.length > remaining) {
      setError(
        `Only ${remaining} more file(s) allowed (limit ${MAX_REFERENCE_MEDIA} total).`
      );
    } else {
      setError(null);
    }

    setUploadingRefMedia(true);
    try {
      const uploaded: string[] = [];
      for (const file of batch) {
        const url = await uploadMediaFile(file, "bespoke");
        uploaded.push(url);
      }
      const nextMedia = [...referenceImages, ...uploaded];
      setReferenceImages(nextMedia);
      await saveNotesAndMedia(notesDraft, nextMedia);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to upload media");
    } finally {
      setUploadingRefMedia(false);
    }
  };

  const handleRemoveReferenceMedia = async (idx: number) => {
    const nextMedia = referenceImages.filter((_, i) => i !== idx);
    setReferenceImages(nextMedia);
    await saveNotesAndMedia(notesDraft, nextMedia);
  };

  const renderBriefContent = () => (
    <div className="space-y-4 text-xs">
      {detail && (
        <div className="space-y-2">
          {detail.customer && (
            <p>
              <span className="text-muted-bronze">Customer:</span>{" "}
              <strong>{detail.customer.full_name}</strong>
            </p>
          )}
          <p>
            <span className="text-muted-bronze">Occasion:</span>{" "}
            <strong>{detail.occasion}</strong>
          </p>
          <p>
            <span className="text-muted-bronze">Fabric:</span>{" "}
            {detail.preferred_fabric || "—"}
          </p>
          <p>
            <span className="text-muted-bronze">Color Palette:</span>{" "}
            {detail.color_palette || "—"}
          </p>
          <p>
            <span className="text-muted-bronze">Budget:</span>{" "}
            {detail.budget_range || "—"}
          </p>
          <p>
            <span className="text-muted-bronze">Stage:</span>{" "}
            <span className="px-2 py-0.5 rounded bg-ivory-silk border border-antique-gold/40 font-medium">
              {detail.status}
            </span>
          </p>
        </div>
      )}

      <div className="space-y-2 pt-2 border-t border-antique-gold/30">
        <label className="block font-semibold text-kanjeevaram-maroon">
          Shared Consultation Notes
        </label>
        <textarea
          rows={5}
          value={notesDraft}
          onChange={(e) => setNotesDraft(e.target.value)}
          placeholder="Capture motif preferences, pallu length, fall/pico, or blouse specs..."
          className="w-full p-2.5 rounded border border-antique-gold/40 bg-ivory-silk text-xs"
        />

        {/* Reference Design Photos / Videos Upload (Max 6) */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-kanjeevaram-maroon">
              Design References ({referenceImages.length}/{MAX_REFERENCE_MEDIA})
            </span>
            <label
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-[11px] font-medium transition ${
                uploadingRefMedia || referenceImages.length >= MAX_REFERENCE_MEDIA
                  ? "bg-antique-gold/30 text-muted-bronze cursor-not-allowed"
                  : "bg-kanjeevaram-maroon text-ivory-silk cursor-pointer hover:bg-deep-maroon"
              }`}
            >
              <Upload className="w-3 h-3 text-gold-shimmer" />
              <span>
                {uploadingRefMedia
                  ? "Uploading..."
                  : referenceImages.length >= MAX_REFERENCE_MEDIA
                  ? "Limit Reached"
                  : "Upload Pics / Videos"}
              </span>
              <input
                type="file"
                multiple
                accept="image/*,video/*"
                disabled={uploadingRefMedia || referenceImages.length >= MAX_REFERENCE_MEDIA}
                onChange={handleReferenceMediaUpload}
                className="hidden"
              />
            </label>
          </div>
          <p className="text-[10px] text-muted-bronze">
            Upload up to {MAX_REFERENCE_MEDIA} inspiration photos or short videos for the atelier team.
          </p>

          {referenceImages.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {referenceImages.map((url, idx) => {
                const isVideo = VIDEO_EXT_RE.test(url);
                return (
                  <div
                    key={`${url}-${idx}`}
                    className="relative rounded border border-antique-gold/40 bg-ivory-silk p-1"
                  >
                    <button
                      type="button"
                      onClick={() => handleRemoveReferenceMedia(idx)}
                      aria-label="Remove reference media"
                      className="absolute -top-1.5 -right-1.5 z-10 w-5 h-5 rounded-full bg-error text-on-error flex items-center justify-center shadow"
                    >
                      <X className="w-3 h-3" />
                    </button>
                    <a href={safeHref(url)} target="_blank" rel="noreferrer" className="block">
                      {isVideo ? (
                        <video
                          src={url}
                          className="w-full h-16 object-cover rounded bg-charcoal-ink"
                        />
                      ) : (
                        <img
                          src={url}
                          alt={`Design reference ${idx + 1}`}
                          className="w-full h-16 object-cover rounded"
                        />
                      )}
                    </a>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleSaveNotes}
          className="w-full py-2 rounded bg-antique-gold text-charcoal-ink font-semibold hover:bg-antique-gold/90 transition"
        >
          Save Notes
        </button>
        {notesSavedMsg && (
          <p className="text-[11px] text-emerald-700">{notesSavedMsg}</p>
        )}
      </div>
    </div>
  );

  if (loadingUser) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-12 text-sm text-muted-bronze">
        Loading Atelier Live...
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto lg:px-6 lg:py-5 h-[calc(100dvh-58px)] lg:h-auto flex flex-col">
      {/* Additional Chat Top Navbar (Title + Schedule Details + Video & Notes Icons) */}
      <div className="bg-sandstone-card border-b lg:border border-antique-gold/50 lg:rounded-t-xl px-3.5 sm:px-5 py-2.5 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-kanjeevaram-maroon shrink-0" />
            <h1 className="font-serif text-base sm:text-xl font-bold text-kanjeevaram-maroon truncate">
              {detail ? `Atelier Live • ${detail.request_number}` : "Atelier Live"}
            </h1>
            {detail && (
              <span className="hidden sm:inline-block px-2 py-0.5 rounded-full bg-antique-gold/25 text-kanjeevaram-maroon text-[11px] font-semibold">
                {detail.occasion}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-bronze mt-0.5">
            <span className="inline-flex items-center gap-1">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  wsConnected ? "bg-emerald-600" : "bg-amber-500"
                }`}
              />
              {wsConnected ? `Live (${peerCount})` : "Connecting..."}
            </span>
            {detail?.occasion && (
              <span className="sm:hidden truncate max-w-[140px] text-charcoal-ink font-medium">
                {detail.occasion}
              </span>
            )}
            {detail?.scheduled_call_at && (
              <span className="inline-flex items-center gap-1 text-kanjeevaram-maroon font-medium">
                <CalendarClock className="w-3 h-3 shrink-0" />
                {new Date(detail.scheduled_call_at).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                })}
                {detail.call_slot_label ? ` • ${detail.call_slot_label}` : ""}
              </span>
            )}
          </div>
        </div>

        {/* Top Navbar Icons: Video Call + Notes */}
        <div className="flex items-center gap-2 shrink-0">
          {!inVideoCall ? (
            <button
              type="button"
              onClick={startVideoCall}
              title="Start Video Call"
              aria-label="Start Video Call"
              className="inline-flex items-center gap-1.5 p-2 sm:px-3.5 sm:py-2 rounded-full sm:rounded-lg bg-kanjeevaram-maroon text-ivory-silk text-xs font-semibold hover:bg-deep-maroon transition"
            >
              <Video className="w-4 h-4" />
              <span className="hidden sm:inline">Video Call</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={endVideoCall}
              title="End Video Call"
              aria-label="End Video Call"
              className="inline-flex items-center gap-1.5 p-2 sm:px-3.5 sm:py-2 rounded-full sm:rounded-lg bg-red-700 text-white text-xs font-semibold hover:bg-red-800 transition"
            >
              <PhoneOff className="w-4 h-4" />
              <span className="hidden sm:inline">End Call</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setNotesDrawerOpen(true)}
            title="Notes & Requirements"
            aria-label="Notes & Requirements"
            className="lg:hidden p-2 rounded-full border border-antique-gold/60 bg-ivory-silk text-kanjeevaram-maroon hover:bg-antique-gold/20 transition"
          >
            <FileText className="w-4 h-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-2 bg-red-50 border-b border-red-200 text-xs text-red-700 shrink-0">
          {error}
        </div>
      )}

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 lg:gap-5 lg:mt-4">
        {/* Main Chat + Video Column */}
        <div className="lg:col-span-2 bg-sandstone-card lg:border border-antique-gold/50 lg:rounded-xl overflow-hidden flex flex-col min-h-0 lg:h-[72vh]">
          {/* Integrated Video Call Stage inside Chat App */}
          {inVideoCall && (
            <div className="bg-charcoal-ink text-ivory-silk p-2.5 sm:p-3 border-b border-antique-gold/40 shrink-0">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center">
                <div className="sm:col-span-2 relative rounded-lg overflow-hidden bg-black aspect-video max-h-48 sm:max-h-none flex items-center justify-center">
                  <video
                    ref={remoteVideoRef}
                    autoPlay
                    playsInline
                    className="w-full h-full object-cover"
                  />
                  {!remoteVideoActive && (
                    <p className="absolute text-xs text-ivory-silk/70 px-4 text-center">
                      {incomingCallFrom
                        ? `Connected with ${incomingCallFrom}...`
                        : "Waiting for the other participant to join video..."}
                    </p>
                  )}
                </div>

                <div className="flex sm:flex-col items-center justify-between gap-2">
                  <div className="relative rounded-lg overflow-hidden bg-black w-28 sm:w-full aspect-video">
                    <video
                      ref={localVideoRef}
                      autoPlay
                      muted
                      playsInline
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-1 left-1.5 text-[10px] bg-black/60 px-1.5 py-0.5 rounded">
                      You
                    </span>
                  </div>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={toggleMic}
                      className={`p-2 rounded-full border ${
                        micMuted
                          ? "bg-red-700 border-red-600 text-white"
                          : "bg-ivory-silk/10 border-ivory-silk/30 text-ivory-silk"
                      }`}
                      title={micMuted ? "Unmute Mic" : "Mute Mic"}
                    >
                      {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={toggleCam}
                      className={`p-2 rounded-full border ${
                        camOff
                          ? "bg-red-700 border-red-600 text-white"
                          : "bg-ivory-silk/10 border-ivory-silk/30 text-ivory-silk"
                      }`}
                      title={camOff ? "Turn Camera On" : "Turn Camera Off"}
                    >
                      {camOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={endVideoCall}
                      className="p-2 rounded-full bg-red-700 text-white hover:bg-red-800"
                      title="Leave Video Call"
                    >
                      <PhoneOff className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Chat Message Thread */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 space-y-3 bg-ivory-silk/70">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-muted-bronze text-xs px-6">
                <p className="font-serif text-lg text-kanjeevaram-maroon mb-1">
                  Welcome to Atelier Live
                </p>
                <p>
                  Chat directly with our textile designer about silk weight, zari motifs,
                  custom blouse, or tap the Video icon above anytime.
                </p>
              </div>
            ) : (
              messages.map((m) => {
                const isMe = m.sender_id === user?.id;
                const isTeam = m.sender_role !== "CUSTOMER";
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
                  >
                    <div className="flex items-center gap-1.5 text-[11px] text-muted-bronze mb-0.5 px-1">
                      <span className="font-medium text-charcoal-ink">{m.sender_name}</span>
                      {isTeam && (
                        <span className="px-1.5 py-0.2 rounded bg-antique-gold/25 text-kanjeevaram-maroon text-[10px] font-semibold">
                          Atelier Team
                        </span>
                      )}
                      <span>
                        {new Date(m.created_at).toLocaleTimeString("en-IN", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <div
                      className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                        isMe
                          ? "bg-kanjeevaram-maroon text-ivory-silk rounded-br-sm"
                          : "bg-sandstone-card border border-antique-gold/40 text-charcoal-ink rounded-bl-sm"
                      }`}
                    >
                      {m.content}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Sticky Bottom Chat Input & Send */}
          <form
            onSubmit={handleSendMessage}
            className="sticky bottom-0 p-2.5 sm:p-3 bg-sandstone-card border-t border-antique-gold/40 flex items-center gap-2 shrink-0"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Message Atelier Live..."
              className="flex-1 px-3.5 py-2.5 rounded-full sm:rounded-lg border border-antique-gold/50 bg-ivory-silk text-sm focus:outline-none focus:border-kanjeevaram-maroon"
            />
            <button
              type="submit"
              disabled={!input.trim()}
              aria-label="Send message"
              className="inline-flex items-center justify-center gap-1.5 p-2.5 sm:px-4 sm:py-2.5 rounded-full sm:rounded-lg bg-kanjeevaram-maroon text-ivory-silk text-xs font-semibold hover:bg-deep-maroon disabled:opacity-50 shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </div>

        {/* Desktop Sidebar: Requirements & Shared Notes */}
        <div className="hidden lg:block bg-sandstone-card border border-antique-gold/50 rounded-xl p-5 space-y-4 h-fit">
          <div className="flex items-center gap-2 border-b border-antique-gold/30 pb-3">
            <FileText className="w-4 h-4 text-kanjeevaram-maroon" />
            <h2 className="font-serif text-xl font-bold text-kanjeevaram-maroon">
              Requirements Brief
            </h2>
          </div>
          {renderBriefContent()}
        </div>
      </div>

      {/* Mobile Notes & Requirements Drawer (Opened from Notes Icon in Top Navbar) */}
      {notesDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-[70] bg-black/40 flex items-end sm:items-center justify-center">
          <div className="w-full max-w-md bg-sandstone-card rounded-t-2xl sm:rounded-2xl border border-antique-gold/60 p-5 space-y-4 max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-antique-gold/30 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-kanjeevaram-maroon" />
                <h2 className="font-serif text-xl font-bold text-kanjeevaram-maroon">
                  Notes &amp; Requirements
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setNotesDrawerOpen(false)}
                aria-label="Close notes"
                className="p-1 text-charcoal-ink"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderBriefContent()}
          </div>
        </div>
      )}
    </div>
  );
}
