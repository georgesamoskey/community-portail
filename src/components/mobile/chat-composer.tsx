"use client";

/** Barre de saisie de `ChatRoomScreen` (app Android). */

import { useRef, useState, type RefObject } from "react";
import { bffFetch } from "@/lib/bff-fetch";
import { useI18n } from "@/lib/i18n/context";
import { compressImage } from "@/lib/secure-store";
import { useGuarded } from "@/lib/use-guarded";
import { MAX_CHAT_FILE_BYTES, pollInput } from "@/lib/chat-compose";
import { mentionHandle } from "@/lib/chat-mentions";
import { ChatEmojiPicker } from "@/components/chat-emoji-picker";
import { VoiceRecorder } from "@/components/voice-recorder";
import { MButton } from "./form";
import { Notice } from "./mm-form";
import { Sheet } from "./tontine-round";

const ICON = {
  camera: "M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM9 2 7.17 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3.17L15 2H9zm3 15a5 5 0 1 1 0-10 5 5 0 0 1 0 10z",
  gallery: "M21 19V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z",
  document: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z",
  poll: "M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zM9 17H7v-7h2v7zm4 0h-2V7h2v10zm4 0h-2v-4h2v4z",
  voice: "M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z",
  commit: "M3 10v4a1 1 0 0 0 1 1h2l3.29 3.29c.63.63 1.71.18 1.71-.71V6.41c0-.89-1.08-1.34-1.71-.71L6 9H4a1 1 0 0 0-1 1zm13.5 2A4.5 4.5 0 0 0 14 7.97v8.05A4.47 4.47 0 0 0 16.5 12z",
  clip: "M16.5 6v11.5a4 4 0 0 1-8 0V5a2.5 2.5 0 0 1 5 0v10.5a1 1 0 0 1-2 0V6H10v9.5a2.5 2.5 0 0 0 5 0V5a4 4 0 0 0-8 0v12.5a5.5 5.5 0 0 0 11 0V6h-1.5z",
  send: "M2.01 21 23 12 2.01 3 2 10l15 2-15 2z",
} as const;

function Glyph({ name, className = "h-6 w-6" }: { name: keyof typeof ICON; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d={ICON[name]} />
    </svg>
  );
}

const ROUND = "inline-flex h-12 w-11 shrink-0 items-center justify-center rounded-full disabled:opacity-40";

export type MentionHit = { id: string; name: string };

export function ChatComposer({
  roomId,
  draft,
  inputRef,
  onDraft,
  reply,
  onCancelReply,
  mentions,
  onMention,
  onSend,
  onSendFile,
  onPosted,
}: {
  roomId: string | null;
  draft: string;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  onDraft: (value: string) => void;
  reply: { sender: string; content: string } | null;
  onCancelReply: () => void;
  mentions: MentionHit[];
  onMention: (name: string) => void;
  onSend: () => void;
  onSendFile: (file: File, caption?: string) => Promise<void>;
  /** Un sondage ou une annonce vient d'être publié. */
  onPosted: (message: unknown) => void;
}) {
  const { t } = useI18n();
  const [panel, setPanel] = useState<"attach" | "emoji" | null>(null);
  const [recording, setRecording] = useState(false);
  const [pending, setPending] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"poll" | "commit" | null>(null);
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [amount, setAmount] = useState("");
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const documents = useRef<HTMLInputElement>(null);
  const fileLock = useRef(false);
  const publish = useGuarded(() => undefined);

  const take = async (list: FileList | null) => {
    const file = list?.[0];
    if (!file) return;
    setPanel(null);
    setFileError(null);
    const ready = await compressImage(file).catch(() => file);
    if (ready.size > MAX_CHAT_FILE_BYTES) {
      setFileError(t("m.chat_attachment_too_large"));
      return;
    }
    setPending(ready);
  };

  const upload = async (file: File, caption?: string) => {
    if (fileLock.current) return;
    fileLock.current = true;
    setSending(true);
    try {
      await onSendFile(file, caption);
    } finally {
      fileLock.current = false;
      setSending(false);
    }
  };

  const submit = () => {
    if (!roomId) return;
    if (pending) {
      const caption = draft.trim() || undefined;
      setPending(null);
      onDraft("");
      void upload(pending, caption);
    } else if (draft.trim()) {
      onSend();
    }
  };

  /** Ferme sauf refus à corriger : un envoi incertain n'est pas relançable. */
  const post = async (path: string, body: unknown) => {
    const outcome = await publish.run(async () => {
      onPosted(
        await bffFetch(`/chat/rooms/${roomId}/${path}`, {
          method: "POST",
          body: JSON.stringify(body),
        }),
      );
    });
    if (outcome === "ok") {
      setDialog(null);
      setQuestion("");
      setOptions(["", ""]);
      setAmount("");
    }
    if (outcome === "unknown") setDialog(null);
  };

  const poll = pollInput(question, options);
  const openDialog = (next: "poll" | "commit") => {
    setPanel(null);
    publish.setMessage(null);
    setDialog(next);
  };

  const tiles: [keyof typeof ICON, string, () => void][] = [
    ["camera", t("m.chat_attach_camera"), () => camera.current?.click()],
    ["gallery", t("m.chat_attach_gallery"), () => gallery.current?.click()],
    ["document", t("m.chat_attach_document"), () => documents.current?.click()],
    ["voice", t("m.parity_c_attach_voice"), () => { setPanel(null); setRecording(true); }],
    ["poll", t("m.chat_attach_poll"), () => openDialog("poll")],
    ["commit", t("chat.publicCommit"), () => openDialog("commit")],
  ];

  return (
    <>
      {reply ? (
        <div className="mb-1.5 flex items-center gap-2 rounded-xl bg-[var(--surface-variant)] py-1 pl-3 pr-1">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium text-brand-600">{t("m.chat_replying_to", { a: reply.sender })}</p>
            <p className="line-clamp-2 text-xs text-ink">{reply.content.slice(0, 80)}</p>
          </div>
          <button type="button" className={ROUND} aria-label={t("m.chat_reply_cancel")} onClick={onCancelReply}>✕</button>
        </div>
      ) : null}

      {mentions.length > 0 ? (
        <ul className="mb-1.5 flex gap-1.5 overflow-x-auto">
          {mentions.map((m) => (
            <li key={m.id} className="shrink-0">
              <button type="button" onClick={() => onMention(m.name)} className="min-h-9 rounded-lg bg-[var(--secondary-container)] px-3 text-sm text-[color:var(--on-secondary-container)]">
                @{mentionHandle(m.name)}
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {panel === "emoji" ? (
        <ChatEmojiPicker
          label={t("chat.emoji")}
          onPick={(emoji) => {
            const el = inputRef.current;
            const start = el?.selectionStart ?? draft.length;
            const end = el?.selectionEnd ?? draft.length;
            onDraft(draft.slice(0, start) + emoji + draft.slice(end));
            requestAnimationFrame(() => {
              el?.focus();
              el?.setSelectionRange(start + emoji.length, start + emoji.length);
            });
          }}
        />
      ) : null}

      {panel === "attach" ? (
        <div className="mb-1.5 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {tiles.map(([icon, label, run]) => (
            <button key={icon} type="button" onClick={run} className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl bg-surface px-1 py-2 text-xs text-ink">
              <span className="text-brand-600"><Glyph name={icon} /></span>
              {label}
            </button>
          ))}
        </div>
      ) : null}
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { void take(e.target.files); e.target.value = ""; }} />
      <input ref={gallery} type="file" accept="image/*,video/mp4,video/quicktime,video/webm" className="hidden" onChange={(e) => { void take(e.target.files); e.target.value = ""; }} />
      <input ref={documents} type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,application/pdf" className="hidden" onChange={(e) => { void take(e.target.files); e.target.value = ""; }} />

      {fileError ? <Notice tone="error">{fileError}</Notice> : null}
      {publish.message && !dialog ? <Notice tone={publish.message.tone}>{publish.message.text}</Notice> : null}
      {sending ? <p role="status" className="px-3 pb-1 text-xs text-ink-mute">{t("m.chat_attachment_sending")}</p> : null}

      {recording && roomId ? (
        <VoiceRecorder
          cancelLabel={t("common.cancel")}
          sendLabel={t("m.parity_c_voice_send")}
          mediaTitle={t("chat.voice")}
          onCancel={() => setRecording(false)}
          onRecorded={(file) => {
            setRecording(false);
            void upload(file);
          }}
        />
      ) : (
        <form className="flex items-end gap-1" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <button type="button" className={ROUND} aria-label={t("chat.emoji")} aria-expanded={panel === "emoji"} disabled={!roomId} onClick={() => setPanel((p) => (p === "emoji" ? null : "emoji"))}>
            <span className="text-xl" aria-hidden>😀</span>
          </button>
          <button type="button" className={`${ROUND} text-brand-600`} aria-label={t("m.chat_attach_file")} aria-expanded={panel === "attach"} disabled={!roomId || sending} onClick={() => setPanel((p) => (p === "attach" ? null : "attach"))}>
            <Glyph name="clip" />
          </button>
          <textarea
            ref={inputRef}
            rows={Math.min(4, draft.split("\n").length)}
            className="max-h-32 min-h-12 min-w-0 flex-1 resize-none rounded-3xl border border-[var(--outline-variant)] bg-surface px-4 py-3 text-base leading-6 text-ink outline-none [field-sizing:content] placeholder:text-ink-faint focus:border-brand-500"
            aria-label={t("m.type_message")}
            placeholder={!roomId ? t("chat.pick") : t(pending ? "m.chat_attachment_caption_hint" : "m.type_message")}
            value={draft}
            disabled={!roomId}
            onChange={(e) => onDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
              e.preventDefault();
              if (mentions[0]) onMention(mentions[0].name);
              else submit();
            }}
          />
          <button
            type="submit"
            disabled={!roomId || sending || (!pending && !draft.trim())}
            aria-label={t(pending ? "m.chat_send_attachment" : "m.send")}
            className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-500 text-white disabled:opacity-40"
          >
            <Glyph name="send" className="h-5 w-5" />
          </button>
        </form>
      )}

      {pending ? (
        <div className="mt-1.5 flex items-center gap-2 rounded-xl bg-[var(--surface-variant)] py-1 pl-3 pr-1 text-ink">
          <Glyph name="document" className="h-5 w-5" />
          <span className="min-w-0 flex-1 truncate text-sm">{pending.name}</span>
          <button type="button" className={ROUND} aria-label={t("common.cancel")} onClick={() => setPending(null)}>✕</button>
        </div>
      ) : null}

      <Sheet open={dialog === "poll"} onClose={() => !publish.busy && setDialog(null)} title={t("m.chat_new_poll")}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (poll) void post("poll", poll); }}>
          <label className="block text-sm font-medium text-ink">
            {t("m.chat_poll_question_label")}
            <input className="m-input mt-1.5" value={question} onChange={(e) => setQuestion(e.target.value)} />
          </label>
          {options.map((value, i) => (
            <label key={i} className="block text-sm font-medium text-ink">
              {t("m.chat_poll_option_label", { a: i + 1 })}
              <input className="m-input mt-1.5" value={value} onChange={(e) => setOptions(options.map((o, j) => (j === i ? e.target.value : o)))} />
            </label>
          ))}
          {options.length < 8 ? (
            <MButton variant="text" onClick={() => setOptions([...options, ""])}>{t("m.chat_poll_add_option")}</MButton>
          ) : null}
          {!poll ? <p className="text-xs text-ink-mute">{t("m.chat_poll_need_two_options")}</p> : null}
          {publish.message?.tone === "error" ? <Notice tone="error">{publish.message.text}</Notice> : null}
          <MButton type="submit" className="w-full" disabled={!poll || publish.busy}>{t("m.chat_poll_create")}</MButton>
        </form>
      </Sheet>

      <Sheet open={dialog === "commit"} onClose={() => !publish.busy && setDialog(null)} title={t("chat.publicCommit")}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (Number(amount) > 0) void post("commitment", { amount: Number(amount) }); }}>
          <label className="block text-sm font-medium text-ink">
            {t("common.amount")}
            <input className="m-input mt-1.5" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} />
          </label>
          {publish.message?.tone === "error" ? <Notice tone="error">{publish.message.text}</Notice> : null}
          <MButton type="submit" className="w-full" disabled={!(Number(amount) > 0) || publish.busy}>{t("chat.announce")}</MButton>
        </form>
      </Sheet>
    </>
  );
}
