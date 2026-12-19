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
  PictureInPicture2,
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

function buildIceConfig(): RTCConfiguration {
  const iceServers: RTCIceServer[] = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" },
  ];
  const turnUrl = process.env.NEXT_PUBLIC_TURN_URL;
  if (turnUrl) {
    iceServers.push({
      urls: turnUrl,
      username: process.env.NEXT_PUBLIC_TURN_USERNAME || undefined,
      credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL || undefined,
    });
  }
  return { iceServers, iceCandidatePoolSize: 10 };
}

function buildWsUrl(requestId: string, token: string | null): string {
  const encodedToken = encodeURIComponent(token || "");
  if (/^https?:\/\//i.test(API_BASE)) {
    const wsBase = API_BASE.replace(/^http/i, "ws").replace(/\/+$/, "");
    return `${wsBase}/ws/calls/${requestId}?token=${encodedToken}`;
  }
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  const basePath = API_BASE.startsWith("/") ? API_BASE : `/${API_BASE}`;
  return `${proto}//${window.location.host}${basePath.replace(/\/+$/, "")}/ws/calls/${requestId}?token=${encodedToken}`;
}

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
  const [videoMinimized, setVideoMinimized] = useState(false);
  const [remoteCallWaiting, setRemoteCallWaiting] = useState<string | null>(null);
  const [remoteVideoActive, setRemoteVideoActive] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [incomingCallFrom, setIncomingCallFrom] = useState<string | null>(null);
  const [callStateText, setCallStateText] = useState<string | null>(null);
  const [pipPos, setPipPos] = useState<{ x: number; y: number } | null>(null);
  const [pipSupported, setPipSupported] = useState(false);
  const [isOsPip, setIsOsPip] = useState(false);
  const [localAspect, setLocalAspect] = useState<string>("16 / 9");
  const [localIsPortrait, setLocalIsPortrait] = useState(false);
  const pipDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const pipContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPipSupported(
      typeof document !== "undefined" && Boolean(document.pictureInPictureEnabled)
    );
  }, []);

  useEffect(() => {
    const vid = remoteVideoRef.current;
    if (!vid) return;
    const onEnter = () => {
      setIsOsPip(true);
      setVideoMinimized(false);
    };
    const onLeave = () => {
      setIsOsPip(false);
      setVideoMinimized(false);
    };
    vid.addEventListener("enterpictureinpicture", onEnter);
    vid.addEventListener("leavepictureinpicture", onLeave);
    return () => {
      vid.removeEventListener("enterpictureinpicture", onEnter);
      vid.removeEventListener("leavepictureinpicture", onLeave);
    };
  }, [inVideoCall]);

  const enterAutoPip = useCallback(async () => {
    if (!inVideoCallRef.current) return;
    if (typeof document !== "undefined" && document.pictureInPictureElement) {
      return;
    }
    const vid = remoteVideoRef.current;
    if (
      vid &&
      typeof document !== "undefined" &&
      Boolean(document.pictureInPictureEnabled) &&
      typeof vid.requestPictureInPicture === "function" &&
      vid.readyState >= 1
    ) {
      try {
        await vid.requestPictureInPicture();
        setIsOsPip(true);
        setVideoMinimized(false);
        return;
      } catch {
        // Browser blocked OS PiP without user gesture; fall back to draggable floating window
      }
    }
    setVideoMinimized(true);
  }, []);

  useEffect(() => {
    if (!inVideoCall) return;

    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        void enterAutoPip();
      }
    };

    const handlePopState = () => {
      if (inVideoCallRef.current) {
        window.history.pushState({ atelierVideoCall: true }, "");
        void enterAutoPip();
      }
    };

    window.history.pushState({ atelierVideoCall: true }, "");
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("popstate", handlePopState);

    try {
      const ms = (navigator as Navigator & {
        mediaSession?: {
          setActionHandler?: (action: string, handler: (() => void) | null) => void;
        };
      }).mediaSession;
      ms?.setActionHandler?.("enterpictureinpicture", () => {
        void enterAutoPip();
      });
    } catch {
      // ignore unsupported MediaSession action
    }

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("popstate", handlePopState);
      try {
        const ms = (navigator as Navigator & {
          mediaSession?: {
            setActionHandler?: (action: string, handler: (() => void) | null) => void;
          };
        }).mediaSession;
        ms?.setActionHandler?.("enterpictureinpicture", null);
      } catch {
        // ignore
      }
    };
  }, [inVideoCall, enterAutoPip]);

  const updateLocalVideoAspect = useCallback(() => {
    const vid = localVideoRef.current;
    if (!vid || !vid.videoWidth || !vid.videoHeight) return;
    setLocalAspect(`${vid.videoWidth} / ${vid.videoHeight}`);
    setLocalIsPortrait(vid.videoHeight > vid.videoWidth);
  }, []);

  useEffect(() => {
    const vid = localVideoRef.current;
    if (!vid) return;
    vid.addEventListener("loadedmetadata", updateLocalVideoAspect);
    vid.addEventListener("resize", updateLocalVideoAspect);
    updateLocalVideoAspect();
    return () => {
      vid.removeEventListener("loadedmetadata", updateLocalVideoAspect);
      vid.removeEventListener("resize", updateLocalVideoAspect);
    };
  }, [inVideoCall, updateLocalVideoAspect]);

  const toggleOsPip = async () => {
    try {
      if (typeof document !== "undefined" && document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        return;
      }
      const vid = remoteVideoRef.current;
      if (!vid || typeof vid.requestPictureInPicture !== "function") {
        setCallStateText("Pop-out Picture-in-Picture is not supported in this browser.");
        return;
      }
      if (vid.readyState < 1) {
        setCallStateText("Wait for the other participant's video before popping out.");
        return;
      }
      await vid.requestPictureInPicture();
      setIsOsPip(true);
      setVideoMinimized(false);
    } catch {
      setCallStateText("Could not open Picture-in-Picture. Make sure remote video is playing.");
    }
  };

  const handlePipPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!videoMinimized) return;
    const el = pipContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    pipDragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: rect.left,
      originY: rect.top,
      moved: false,
    };
    el.setPointerCapture(e.pointerId);
  };

  const handlePipPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!videoMinimized) return;
    const drag = pipDragRef.current;
    const el = pipContainerRef.current;
    if (!drag || !el || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      drag.moved = true;
    }
    const rect = el.getBoundingClientRect();
    const maxX = Math.max(8, window.innerWidth - rect.width - 8);
    const maxY = Math.max(8, window.innerHeight - rect.height - 8);
    const nextX = Math.min(maxX, Math.max(8, drag.originX + dx));
    const nextY = Math.min(maxY, Math.max(8, drag.originY + dy));
    setPipPos({ x: nextX, y: nextY });
  };

  const handlePipPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!videoMinimized) return;
    const drag = pipDragRef.current;
    const el = pipContainerRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    if (el) {
      try {
        el.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    pipDragRef.current = null;
    if (!drag.moved) {
      setTimeout(() => setVideoMinimized(false), 0);
    }
  };

  const inVideoCallRef = useRef(false);
  useEffect(() => {
    inVideoCallRef.current = inVideoCall;
  }, [inVideoCall]);

  const wsRef = useRef<WebSocket | null>(null);
  const sseRef = useRef<EventSource | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const clientIdRef = useRef<string>(
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (inVideoCall && localVideoRef.current && localStreamRef.current) {
      if (localVideoRef.current.srcObject !== localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      localVideoRef.current.play().catch(() => {});
    }
    if (inVideoCall && remoteVideoRef.current && remoteStreamRef.current) {
      if (remoteVideoRef.current.srcObject !== remoteStreamRef.current) {
        remoteVideoRef.current.srcObject = remoteStreamRef.current;
      }
      remoteVideoRef.current.play().catch(() => {});
    }
  }, [inVideoCall]);

  const sendSignal = useCallback(
    async (payload: Record<string, unknown>) => {
      if (!requestId) return;
      const body = { ...payload, client_id: clientIdRef.current };
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify(body));
        return;
      }
      try {
        await apiFetch(`/bespoke/requests/${requestId}/signal`, {
          method: "POST",
          body: JSON.stringify(body),
        });
      } catch (err) {
        setError(
          err instanceof Error ? `Signaling error: ${err.message}` : "Failed to send call signal"
        );
      }
    },
    [requestId]
  );

  const flushPendingCandidates = useCallback(async (pc: RTCPeerConnection) => {
    if (!pc.remoteDescription) return;
    const queued = pendingCandidatesRef.current.splice(0);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // ignore stale ICE candidate
      }
    }
  }, []);

  const cleanupMedia = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    remoteStreamRef.current = null;
    pendingCandidatesRef.current = [];
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    setInVideoCall(false);
    setVideoMinimized(false);
    setRemoteVideoActive(false);
    setMicMuted(false);
    setCamOff(false);
    setIncomingCallFrom(null);
    setCallStateText(null);
  }, []);

  const ensurePeerConnection = useCallback(async () => {
    if (pcRef.current) return pcRef.current;

    let stream: MediaStream | null = null;
    if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: false, audio: true });
          setCallStateText("Camera unavailable — joined with audio only.");
        } catch {
          setCallStateText("Camera & mic unavailable — joined in listen-only mode.");
        }
      }
    } else {
      setCallStateText("Browser media requires HTTPS — joined in listen-only mode.");
    }

    localStreamRef.current = stream;
    if (localVideoRef.current && stream) {
      localVideoRef.current.srcObject = stream;
    }

    const pc = new RTCPeerConnection(buildIceConfig());
    pcRef.current = pc;

    if (stream) {
      stream.getTracks().forEach((track) => pc.addTrack(track, stream!));
    } else {
      pc.addTransceiver("video", { direction: "recvonly" });
      pc.addTransceiver("audio", { direction: "recvonly" });
    }

    pc.ontrack = (event) => {
      let remoteStream = event.streams?.[0];
      if (!remoteStream) {
        remoteStream = remoteStreamRef.current || new MediaStream();
        remoteStream.addTrack(event.track);
      }
      remoteStreamRef.current = remoteStream;
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStream;
      }
      setRemoteVideoActive(true);
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        void sendSignal({
          type: "ice_candidate",
          candidate: event.candidate.toJSON ? event.candidate.toJSON() : event.candidate,
        });
      }
    };

    pc.oniceconnectionstatechange = () => {
      const state = pc.iceConnectionState;
      if (state === "connected" || state === "completed") {
        setCallStateText(null);
      } else if (state === "checking") {
        setCallStateText("Establishing peer connection...");
      } else if (state === "failed") {
        setCallStateText(
          "Direct peer connection failed (firewall/NAT). A TURN relay may be needed across networks."
        );
      } else if (state === "disconnected") {
        setCallStateText("Connection interrupted — attempting to reconnect...");
      }
    };

    return pc;
  }, [sendSignal]);

  const startVideoCall = async () => {
    setError(null);
    setRemoteCallWaiting(null);
    setInVideoCall(true);
    setVideoMinimized(false);
    setIncomingCallFrom(null);
    setCallStateText("Call started — waiting for participant to join...");
    try {
      await ensurePeerConnection();
      await sendSignal({ type: "video_join" });
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? `Camera/Mic error: ${err.message}`
          : "Could not access camera or microphone"
      );
      cleanupMedia();
    }
  };

  const joinVideoCall = async () => {
    setError(null);
    setIncomingCallFrom(remoteCallWaiting || "Participant");
    setRemoteCallWaiting(null);
    setInVideoCall(true);
    setVideoMinimized(false);
    setCallStateText("Joining video call...");
    try {
      const pc = await ensurePeerConnection();
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await sendSignal({
        type: "video_offer",
        sdp: pc.localDescription || offer,
      });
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
    void sendSignal({ type: "video_leave" });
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
    let disposed = false;

    const handleIncomingEvent = async (data: Record<string, any>) => {
      if (data.type === "chat" && data.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message]
        );
        return;
      }
      if (data.type === "presence") {
        if (typeof data.peers === "number") setPeerCount(data.peers);
        if (data.event === "joined" && data.user_id !== user.id && inVideoCallRef.current) {
          void sendSignal({ type: "video_join" });
        }
        return;
      }
      if (data.type === "notes_updated") {
        setNotesDraft(data.notes || "");
        if (Array.isArray(data.reference_images)) {
          setReferenceImages(data.reference_images);
        }
        setNotesSavedMsg(`Updated by ${data.updated_by}`);
        return;
      }

      const isSelfSignal =
        (data.client_id && data.client_id === clientIdRef.current) ||
        (!data.client_id && data.sender_id && data.sender_id === user.id);
      if (isSelfSignal) return;

      if (data.type === "video_join") {
        if (!inVideoCallRef.current) {
          setRemoteCallWaiting(data.sender_name || "Participant");
        }
      } else if (data.type === "video_offer" && data.sdp) {
        if (!inVideoCallRef.current) {
          setRemoteCallWaiting(data.sender_name || "Participant");
          return;
        }
        setIncomingCallFrom(data.sender_name || "Participant");
        setCallStateText("Connecting video...");
        try {
          const pc = await ensurePeerConnection();
          await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
          await flushPendingCandidates(pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await sendSignal({
            type: "video_answer",
            sdp: pc.localDescription || answer,
          });
        } catch (err: unknown) {
          setError(
            err instanceof Error ? `Video error: ${err.message}` : "Could not answer video call"
          );
        }
      } else if (data.type === "video_answer" && data.sdp && pcRef.current) {
        await pcRef.current.setRemoteDescription(new RTCSessionDescription(data.sdp));
        await flushPendingCandidates(pcRef.current);
      } else if (data.type === "ice_candidate" && data.candidate) {
        if (pcRef.current && pcRef.current.remoteDescription) {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(data.candidate));
        } else {
          pendingCandidatesRef.current.push(data.candidate);
        }
      } else if (data.type === "video_leave") {
        setRemoteCallWaiting(null);
        if (inVideoCallRef.current) {
          cleanupMedia();
        }
      }
    };

    const startSseFallback = () => {
      if (disposed || sseRef.current) return;
      const base = API_BASE.replace(/\/+$/, "");
      const sseUrl = `${base}/bespoke/requests/${requestId}/events?token=${encodeURIComponent(token || "")}`;
      const es = new EventSource(sseUrl, { withCredentials: true });
      sseRef.current = es;

      es.onopen = () => {
        if (!disposed) setWsConnected(true);
      };
      es.onerror = () => {
        if (!disposed && es.readyState === EventSource.CLOSED) {
          setWsConnected(false);
        }
      };
      es.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          void handleIncomingEvent(data);
        } catch {
          // ignore malformed frames
        }
      };
    };

    let wsOpened = false;
    try {
      const ws = new WebSocket(buildWsUrl(requestId, token));
      wsRef.current = ws;

      ws.onopen = () => {
        wsOpened = true;
        if (!disposed) setWsConnected(true);
      };
      ws.onclose = () => {
        if (disposed) return;
        setWsConnected(false);
        if (!wsOpened) {
          wsRef.current = null;
          startSseFallback();
        }
      };
      ws.onerror = () => {
        if (!wsOpened && !disposed) {
          ws.close();
        }
      };
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          void handleIncomingEvent(data);
        } catch {
          // ignore malformed frames
        }
      };
    } catch {
      startSseFallback();
    }

    return () => {
      disposed = true;
      wsRef.current?.close();
      wsRef.current = null;
      sseRef.current?.close();
      sseRef.current = null;
      cleanupMedia();
    };
  }, [
    user,
    loadingUser,
    requestId,
    router,
    ensurePeerConnection,
    cleanupMedia,
    flushPendingCandidates,
    sendSignal,
  ]);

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
    <div className="max-w-7xl mx-auto lg:px-6 lg:py-5 h-[calc(100dvh-68px)] lg:h-auto flex flex-col">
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

        {/* Top Navbar Icons: Video Call / Join Call + Notes */}
        <div className="flex items-center gap-2 shrink-0">
          {!inVideoCall ? (
            remoteCallWaiting ? (
              <button
                type="button"
                onClick={joinVideoCall}
                title="Join Video Call"
                aria-label="Join Video Call"
                className="inline-flex items-center gap-1.5 p-2 sm:px-3.5 sm:py-2 rounded-full sm:rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 transition animate-pulse"
              >
                <Video className="w-4 h-4" />
                <span className="hidden sm:inline">Join Call</span>
              </button>
            ) : (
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
            )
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

      {!inVideoCall && remoteCallWaiting && (
        <div className="px-3.5 sm:px-5 py-2.5 bg-emerald-50 border-b lg:border lg:rounded-xl lg:mt-3 border-emerald-300 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0 text-xs text-emerald-900">
            <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse shrink-0" />
            <span className="truncate font-medium">
              <strong>{remoteCallWaiting}</strong> started a video call and is waiting
            </span>
          </div>
          <button
            type="button"
            onClick={joinVideoCall}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 shrink-0 transition"
          >
            <Video className="w-3.5 h-3.5" />
            Join Call
          </button>
        </div>
      )}

      {error && (
        <div className="px-4 py-2 bg-red-50 border-b border-red-200 text-xs text-red-700 shrink-0">
          {error}
        </div>
      )}

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 lg:gap-5 lg:mt-4">
        {/* Main Chat + Video Column */}
        <div className="lg:col-span-2 bg-sandstone-card lg:border border-antique-gold/50 lg:rounded-xl overflow-hidden flex flex-col min-h-0 lg:h-[72vh]">
          {/* Chat Message Thread */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 pb-20 sm:p-4 sm:pb-20 lg:pb-4 space-y-3 bg-ivory-silk/70">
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
                const viewerIsTeam = user?.role !== "CUSTOMER";
                const isMe = viewerIsTeam
                  ? m.sender_id === user?.id || m.sender_role !== "CUSTOMER"
                  : m.sender_id === user?.id || m.sender_role === "CUSTOMER";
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
            className="fixed bottom-0 inset-x-0 z-30 lg:static p-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] sm:p-3 lg:pb-3 bg-sandstone-card border-t border-antique-gold/40 flex items-center gap-2 shrink-0"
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
      {/* Single Persistent Video Call Window (Hidden cleanly when OS PiP is active; switches to draggable floating preview when minimized) */}
      {inVideoCall && (
        <div
          className={
            isOsPip
              ? "fixed bottom-4 right-4 z-[80] w-px h-px opacity-0 pointer-events-none overflow-hidden"
              : videoMinimized
                ? "fixed inset-0 pointer-events-none z-[80]"
                : "fixed inset-0 z-[80] bg-charcoal-ink/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-5"
          }
        >
          <div
            ref={pipContainerRef}
            onPointerDown={handlePipPointerDown}
            onPointerMove={handlePipPointerMove}
            onPointerUp={handlePipPointerUp}
            onPointerCancel={handlePipPointerUp}
            style={
              videoMinimized && !isOsPip && pipPos
                ? { left: `${pipPos.x}px`, top: `${pipPos.y}px` }
                : undefined
            }
            title={videoMinimized ? "Drag to move • Click to expand video call" : undefined}
            className={
              videoMinimized
                ? `fixed w-44 sm:w-56 aspect-video bg-black text-ivory-silk rounded-2xl border-2 border-antique-gold/70 shadow-2xl overflow-hidden cursor-grab active:cursor-grabbing select-none touch-none pointer-events-auto ${
                    pipPos ? "" : "bottom-4 right-4"
                  }`
                : "relative w-full h-full max-w-6xl max-h-[92dvh] bg-black text-ivory-silk rounded-2xl border border-antique-gold/50 shadow-2xl overflow-hidden flex flex-col"
            }
          >
            {/* Top Bar — Full Window Only */}
            {!videoMinimized && (
              <div className="flex items-center justify-between px-4 py-2.5 bg-charcoal-ink/85 border-b border-antique-gold/30 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <span className="font-serif text-sm sm:text-base font-semibold text-ivory-silk truncate">
                    {detail ? `Atelier Live Video • ${detail.request_number}` : "Atelier Live Video"}
                  </span>
                  {incomingCallFrom && (
                    <span className="hidden sm:inline-block text-xs text-ivory-silk/70 truncate">
                      • {incomingCallFrom}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {pipSupported && (
                    <button
                      type="button"
                      onClick={toggleOsPip}
                      title={isOsPip ? "Return video to page" : "Open Picture-in-Picture"}
                      aria-label={isOsPip ? "Return video to page" : "Open Picture-in-Picture"}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition ${
                        isOsPip
                          ? "border-antique-gold bg-antique-gold/25 text-gold-shimmer"
                          : "border-ivory-silk/25 bg-ivory-silk/10 hover:bg-ivory-silk/20"
                      }`}
                    >
                      <PictureInPicture2 className="w-4 h-4" />
                      <span className="hidden sm:inline">{isOsPip ? "In PiP" : "PiP"}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Single Persistent Video Stage */}
            <div
              className={
                videoMinimized
                  ? "relative w-full h-full bg-black flex items-center justify-center overflow-hidden pointer-events-none"
                  : "relative flex-1 min-h-0 bg-black flex items-center justify-center overflow-hidden"
              }
            >
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                className={
                  videoMinimized
                    ? "w-full h-full object-cover pointer-events-none"
                    : "w-full h-full object-contain sm:object-cover"
                }
              />
              {!remoteVideoActive && (
                <div
                  className={
                    videoMinimized
                      ? "absolute inset-0 flex items-center justify-center bg-charcoal-ink/85 pointer-events-none"
                      : "absolute px-6 text-center max-w-md pointer-events-none"
                  }
                >
                  <p
                    className={
                      videoMinimized
                        ? "text-[11px] text-ivory-silk/80 px-3 text-center line-clamp-2"
                        : "text-xs sm:text-sm text-ivory-silk/75"
                    }
                  >
                    {callStateText ||
                      (incomingCallFrom
                        ? `Connected with ${incomingCallFrom}...`
                        : "Waiting for the other participant to join video...")}
                  </p>
                </div>
              )}
              {!videoMinimized && remoteVideoActive && callStateText && (
                <span className="absolute top-3 left-3 text-xs bg-black/75 text-ivory-silk px-2.5 py-1 rounded-md border border-ivory-silk/15">
                  {callStateText}
                </span>
              )}
              {videoMinimized && (
                <span className="absolute top-2 left-2 w-2 h-2 rounded-full bg-emerald-500 animate-pulse pointer-events-none" />
              )}

              {/* Single Persistent Self-View PiP (Adapts to Portrait or Landscape Camera Input) */}
              <div
                style={{ aspectRatio: localAspect }}
                className={
                  videoMinimized
                    ? `absolute bottom-1.5 right-1.5 ${
                        localIsPortrait ? "w-10 sm:w-12" : "w-14 sm:w-16"
                      } rounded-lg overflow-hidden border border-antique-gold/70 bg-charcoal-ink shadow pointer-events-none`
                    : `absolute bottom-3 right-3 sm:bottom-4 sm:right-4 ${
                        localIsPortrait ? "w-20 sm:w-28" : "w-28 sm:w-44"
                      } max-h-[38%] rounded-xl overflow-hidden bg-charcoal-ink border-2 border-antique-gold/70 shadow-xl`
                }
              >
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  onLoadedMetadata={updateLocalVideoAspect}
                  className="w-full h-full object-cover"
                />
                {!videoMinimized && (
                  <span className="absolute bottom-1 left-1.5 text-[10px] bg-black/65 px-1.5 py-0.5 rounded">
                    You
                  </span>
                )}
              </div>
            </div>

            {/* Bottom Control Dock — Full Window Only (Mute, Camera, End Call) */}
            {!videoMinimized && (
              <div className="px-4 py-3.5 bg-charcoal-ink/90 border-t border-antique-gold/25 flex items-center justify-center gap-3 sm:gap-4 shrink-0">
                <button
                  type="button"
                  onClick={toggleMic}
                  className={`p-3 rounded-full border transition ${
                    micMuted
                      ? "bg-red-700 border-red-600 text-white"
                      : "bg-ivory-silk/10 border-ivory-silk/30 text-ivory-silk hover:bg-ivory-silk/20"
                  }`}
                  title={micMuted ? "Unmute Mic" : "Mute Mic"}
                  aria-label={micMuted ? "Unmute Mic" : "Mute Mic"}
                >
                  {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                </button>
                <button
                  type="button"
                  onClick={toggleCam}
                  className={`p-3 rounded-full border transition ${
                    camOff
                      ? "bg-red-700 border-red-600 text-white"
                      : "bg-ivory-silk/10 border-ivory-silk/30 text-ivory-silk hover:bg-ivory-silk/20"
                  }`}
                  title={camOff ? "Turn Camera On" : "Turn Camera Off"}
                  aria-label={camOff ? "Turn Camera On" : "Turn Camera Off"}
                >
                  {camOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
                </button>
                <button
                  type="button"
                  onClick={endVideoCall}
                  className="px-5 py-3 rounded-full bg-red-700 text-white hover:bg-red-800 inline-flex items-center gap-2 text-xs font-semibold transition"
                  title="End Video Call"
                  aria-label="End Video Call"
                >
                  <PhoneOff className="w-5 h-5" />
                  <span className="hidden sm:inline">End Call</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
