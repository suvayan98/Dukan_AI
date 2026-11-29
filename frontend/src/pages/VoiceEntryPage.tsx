import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Mic,
  Square,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Trash2,
  Send,
  RotateCcw,
  History,
  Wifi,
  WifiOff,
  Loader2,
  Terminal,
  UserCheck,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import {
  Customer,
  CustomerMatchCandidate,
  PaymentStatus,
  ProductUnit,
  TransactionItem,
  VoiceCommandResult,
  VoiceExtracted,
  VoiceProcessResponse,
  VoiceRecord,
} from '../types';
import { useApp } from '../context/AppContext';
import { formatCurrency, formatDateTime } from '../utils/format';

const SAMPLE_COMMANDS = [
  'Ramesh ne 2 kilo chawal 120 rupaye ka aur ek litre tel 150 rupaye ka liya udhaar mein',
  'Ramesh ne 2 kilo chawal liya aur Suresh ne 1 litre tel udhaar liya',
  'Priya Sharma ne aadha kilo cheeni 25 rupaye aur dedh litre doodh 90 rupaye liya',
];

const SMART_COMMAND_CHIPS = [
  "Show Ramesh's outstanding balance",
  'Suresh paid 500 rupees',
  "Show today's sales",
  'Undo my last transaction',
  'Show customers with pending payments',
];

const UNITS: ProductUnit[] = ['kg', 'gram', 'litre', 'ml', 'piece', 'packet', 'dozen'];

interface EditableDraft {
  id: string;
  customerName: string;
  customerId: number | null;
  customerMatches: CustomerMatchCandidate[];
  items: TransactionItem[];
  total: number;
  paymentStatus: PaymentStatus;
  amountPaid: number;
  notes: string;
  idempotencyKey: string;
  needsClarification: boolean;
  clarificationMessage?: string | null;
  saved: boolean;
}

export const VoiceEntryPage: React.FC = () => {
  const { t, language, isOnline, showToast, queueTransactionOffline } = useApp();

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);

  const [manualText, setManualText] = useState('');
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [executingCmd, setExecutingCmd] = useState(false);

  const [result, setResult] = useState<VoiceProcessResponse | null>(null);
  const [drafts, setDrafts] = useState<EditableDraft[]>([]);
  const [commandResult, setCommandResult] = useState<VoiceCommandResult | null>(null);

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [history, setHistory] = useState<VoiceRecord[]>([]);

  const loadSupportingData = async () => {
    try {
      const [custList, histList] = await Promise.all([
        apiRequest<Customer[]>('/customers'),
        apiRequest<VoiceRecord[]>('/voice/history'),
      ]);
      setCustomers(custList);
      setHistory(histList);
    } catch {
      // ignore background load error
    }
  };

  useEffect(() => {
    loadSupportingData();
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, []);

  const toEditableDraft = (ext: VoiceExtracted, idx: number): EditableDraft => {
    const computedTotal = Number(ext.total) || 0;
    const status = ext.payment_status || 'paid';
    return {
      id: `${Date.now()}-${idx}`,
      customerName: ext.customer_name || '',
      customerId: ext.customer_id ?? null,
      customerMatches: ext.customer_matches || [],
      items: (ext.items || []).map((it) => ({
        product_id: it.product_id ?? null,
        product_name: it.product_name || '',
        quantity: Number(it.quantity) || 1,
        unit: it.unit || 'piece',
        unit_price: Number(it.unit_price) || 0,
        subtotal: Number(it.subtotal) || 0,
      })),
      total: computedTotal,
      paymentStatus: status,
      amountPaid:
        status === 'paid'
          ? Number(ext.amount_paid ?? computedTotal)
          : status === 'unpaid'
          ? 0
          : Number(ext.amount_paid ?? 0),
      notes: '',
      idempotencyKey: `voice-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 8)}`,
      needsClarification: Boolean(ext.needs_clarification),
      clarificationMessage: ext.clarification_message,
      saved: false,
    };
  };

  const populateFromResponse = (res: VoiceProcessResponse) => {
    setResult(res);
    setCommandResult(res.command_result ?? null);

    if (res.command_result) {
      setDrafts([]);
      return;
    }

    const list =
      res.extracted_customers && res.extracted_customers.length > 0
        ? res.extracted_customers
        : res.extracted
        ? [res.extracted]
        : [];
    setDrafts(list.map((ext, idx) => toEditableDraft(ext, idx)));
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (audioUrl) URL.revokeObjectURL(audioUrl);
        setAudioBlob(blob);
        setAudioUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((track) => track.stop());
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      showToast('Microphone permission denied or unavailable', 'error');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
  };

  const handleSubmitAudio = async () => {
    if (!audioBlob) return;
    setProcessing(true);
    try {
      const formData = new FormData();
      formData.append('file', audioBlob, 'recording.webm');
      formData.append('language', language);
      const res = await apiRequest<VoiceProcessResponse>('/voice/process', {
        method: 'POST',
        body: formData,
      });
      populateFromResponse(res);
      loadSupportingData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Voice processing failed', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleParseText = async (textToParse: string) => {
    if (!textToParse.trim()) return;
    setProcessing(true);
    try {
      const res = await apiRequest<VoiceProcessResponse>('/voice/parse-text', {
        method: 'POST',
        body: JSON.stringify({ text: textToParse.trim() }),
      });
      populateFromResponse(res);
      loadSupportingData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Text parsing failed', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleSmartCommandChip = async (cmdText: string) => {
    setManualText(cmdText);
    setProcessing(true);
    try {
      const res = await apiRequest<VoiceProcessResponse>('/voice/command', {
        method: 'POST',
        body: JSON.stringify({ text: cmdText }),
      });
      populateFromResponse(res);
    } catch {
      await handleParseText(cmdText);
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirmSmartCommand = async () => {
    if (!commandResult) return;
    setExecutingCmd(true);
    try {
      if (commandResult.command_type === 'record_payment') {
        const d = commandResult.data || {};
        await apiRequest('/payments', {
          method: 'POST',
          body: JSON.stringify({
            customer_id: d.customer_id,
            amount: Number(d.amount || 0),
            payment_method: 'cash',
            notes: 'Recorded via Voice Command',
          }),
        });
        showToast('Payment recorded!', 'success');
        setCommandResult(null);
        setResult(null);
      } else if (commandResult.command_type === 'undo_last') {
        const txId = commandResult.data?.transaction_id;
        if (txId) {
          await apiRequest(`/transactions/${txId}/reverse`, { method: 'POST' });
          showToast('Last transaction reversed!', 'success');
          setCommandResult(null);
          setResult(null);
        }
      }
      loadSupportingData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Command execution failed', 'error');
    } finally {
      setExecutingCmd(false);
    }
  };

  const updateDraft = (draftIdx: number, updater: (d: EditableDraft) => EditableDraft) => {
    setDrafts((prev) => prev.map((d, i) => (i === draftIdx ? updater(d) : d)));
  };

  const handleItemChange = (
    draftIdx: number,
    itemIdx: number,
    field: keyof TransactionItem,
    value: string | number
  ) => {
    updateDraft(draftIdx, (d) => {
      const nextItems = [...d.items];
      const item = { ...nextItems[itemIdx], [field]: value };
      if (field === 'quantity' || field === 'unit_price') {
        item.subtotal = Number((Number(item.quantity || 0) * Number(item.unit_price || 0)).toFixed(2));
      }
      nextItems[itemIdx] = item;
      const sum = nextItems.reduce((acc, it) => acc + (Number(it.subtotal) || 0), 0);
      return {
        ...d,
        items: nextItems,
        total: sum,
        amountPaid:
          d.paymentStatus === 'paid' ? sum : d.paymentStatus === 'unpaid' ? 0 : d.amountPaid,
      };
    });
  };

  const saveSingleDraft = async (draftIdx: number): Promise<boolean> => {
    const d = drafts[draftIdx];
    if (!d || d.saved) return true;
    if (!d.customerName.trim()) {
      showToast('Please enter a customer name', 'error');
      return false;
    }
    if (d.items.length === 0) {
      showToast('Please add at least one item', 'error');
      return false;
    }

    const payload = {
      idempotency_key: d.idempotencyKey,
      customer_name: d.customerName.trim(),
      customer_id: d.customerId,
      items: d.items,
      total: d.total,
      amount_paid: d.amountPaid,
      payment_status: d.paymentStatus,
      voice_record_id: result?.voice_record_id ?? null,
      notes: d.notes,
    };

    if (!isOnline) {
      queueTransactionOffline(payload);
      showToast(`Offline: queued bill for ${d.customerName}`, 'info');
      updateDraft(draftIdx, (prev) => ({ ...prev, saved: true }));
      return true;
    }

    try {
      await apiRequest('/transactions', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      updateDraft(draftIdx, (prev) => ({ ...prev, saved: true }));
      return true;
    } catch (err) {
      if (err instanceof TypeError) {
        queueTransactionOffline(payload);
        showToast(`Network unreachable: queued bill for ${d.customerName}`, 'info');
        updateDraft(draftIdx, (prev) => ({ ...prev, saved: true }));
        return true;
      }
      showToast(err instanceof Error ? err.message : 'Failed to save transaction', 'error');
      return false;
    }
  };

  const handleConfirmSingle = async (e: React.FormEvent, draftIdx: number) => {
    e.preventDefault();
    setSaving(true);
    try {
      const ok = await saveSingleDraft(draftIdx);
      if (ok && isOnline) {
        showToast(t.voice.savedSuccess, 'success');
        loadSupportingData();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmAll = async () => {
    setSaving(true);
    try {
      let allOk = true;
      for (let i = 0; i < drafts.length; i += 1) {
        if (!drafts[i].saved) {
          const ok = await saveSingleDraft(i);
          if (!ok) allOk = false;
        }
      }
      if (allOk && isOnline) {
        showToast(t.voice.savedSuccess, 'success');
        loadSupportingData();
      }
    } finally {
      setSaving(false);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const unsavedCount = drafts.filter((d) => !d.saved).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
            {t.voice.title}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.voice.subtitle}</p>
        </div>
        <div
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border self-start ${
            isOnline
              ? 'bg-emerald-50/80 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/70'
              : 'bg-amber-50/80 text-amber-700 border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/70'
          }`}
        >
          {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
          <span>{isOnline ? t.common.online : t.common.offline}</span>
        </div>
      </div>

      <div className="glass-surface p-3.5 rounded-2xl text-xs sm:text-sm text-slate-700 dark:text-slate-200 flex items-start gap-2.5">
        <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-brand-600 dark:text-brand-400" />
        <span>{t.voice.internetNote}</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-surface rounded-3xl p-6 flex flex-col items-center justify-center text-center">
          <div className="relative my-4">
            {isRecording && (
              <motion.span
                animate={{ scale: [1, 1.35, 1], opacity: [0.45, 0.1, 0.45] }}
                transition={{ repeat: Infinity, duration: 1.4 }}
                className="absolute inset-0 rounded-full bg-rose-500"
              />
            )}
            <button
              type="button"
              onClick={isRecording ? stopRecording : startRecording}
              disabled={processing}
              className={`relative z-10 w-28 h-28 rounded-full flex items-center justify-center text-white shadow-soft transition-[transform,background-color] active:scale-95 ${
                isRecording
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-brand-600 hover:bg-brand-700'
              }`}
              aria-label={isRecording ? 'Stop Recording' : 'Start Recording'}
            >
              {isRecording ? <Square className="w-10 h-10" /> : <Mic className="w-12 h-12" />}
            </button>
          </div>

          <p className="text-base font-semibold text-slate-900 dark:text-white mt-2">
            {isRecording ? t.voice.recording : t.voice.tapToSpeak}
          </p>
          <p className="text-2xl font-mono font-semibold text-brand-600 dark:text-brand-400 mt-1 tabular-nums">
            {formatTimer(recordingSeconds)}
          </p>

          {audioUrl && !isRecording && (
            <div className="w-full mt-5 space-y-3 pt-4 border-t border-black/5 dark:border-white/10">
              <audio controls src={audioUrl} className="w-full" />
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleSubmitAudio}
                  disabled={processing}
                  className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm flex items-center gap-2 transition-colors disabled:opacity-60"
                >
                  {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>{t.voice.submitAudio}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAudioBlob(null);
                    if (audioUrl) URL.revokeObjectURL(audioUrl);
                    setAudioUrl(null);
                  }}
                  className="px-4 py-2.5 rounded-xl glass-subtle text-slate-700 dark:text-slate-200 font-medium text-sm flex items-center gap-1.5 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>{t.voice.reRecord}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="glass-surface rounded-3xl p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div>
              <h2 className="font-semibold text-slate-900 dark:text-white text-base mb-2.5">
                {t.voice.sampleCommands}
              </h2>
              <div className="flex flex-col gap-2">
                {SAMPLE_COMMANDS.map((cmd, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={processing}
                    onClick={() => {
                      setManualText(cmd);
                      handleParseText(cmd);
                    }}
                    className="text-left p-2.5 rounded-xl glass-subtle hover:bg-white/80 dark:hover:bg-slate-800/70 text-xs sm:text-sm text-slate-700 dark:text-slate-200 transition-colors"
                  >
                    “{cmd}”
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                <span>Smart voice commands</span>
              </p>
              <div className="flex flex-wrap gap-1.5">
                {SMART_COMMAND_CHIPS.map((cmd) => (
                  <button
                    key={cmd}
                    type="button"
                    disabled={processing}
                    onClick={() => handleSmartCommandChip(cmd)}
                    className="px-2.5 py-1.5 rounded-lg glass-subtle hover:bg-white/80 dark:hover:bg-slate-800/70 text-xs font-medium text-brand-600 dark:text-brand-400 transition-colors"
                  >
                    {cmd}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-black/5 dark:border-white/10">
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              {t.voice.orTypeCommand}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={manualText}
                onChange={(e) => setManualText(e.target.value)}
                placeholder="Ramesh ne 2 kilo chawal 120 rupaye..."
                className="flex-1 px-3.5 py-2.5 rounded-xl glass-subtle text-sm outline-none focus:ring-2 focus:ring-brand-500/40"
              />
              <button
                type="button"
                disabled={processing || !manualText.trim()}
                onClick={() => handleParseText(manualText)}
                className="px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm shrink-0 disabled:opacity-60 flex items-center gap-1.5 transition-colors"
              >
                {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span className="hidden sm:inline">{t.voice.parseTextBtn}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {processing && (
        <div className="glass-surface p-5 rounded-2xl flex items-center justify-center gap-3 text-brand-600 dark:text-brand-400 font-medium">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>{t.voice.processing}</span>
        </div>
      )}

      {/* Smart Command Result Card */}
      {commandResult && !processing && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-surface rounded-3xl p-5 sm:p-6 ring-2 ring-brand-500/40 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Terminal className="w-5 h-5 text-brand-600 dark:text-brand-400" />
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                Smart Command
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setCommandResult(null)}
              className="text-xs font-medium text-slate-500 hover:text-slate-700"
            >
              {t.common.close}
            </button>
          </div>
          <p className="text-sm text-slate-800 dark:text-slate-100 font-medium">
            {commandResult.message}
          </p>

          {Array.isArray(commandResult.data?.customers) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(commandResult.data.customers as Array<Record<string, unknown>>).map((c, idx) => (
                <div key={idx} className="p-3 rounded-xl glass-subtle flex items-center justify-between">
                  <span className="text-sm font-medium">{String(c.name ?? '')}</span>
                  <span className="text-sm font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                    {formatCurrency(Number(c.outstanding_balance ?? 0))}
                  </span>
                </div>
              ))}
            </div>
          )}

          {commandResult.requires_confirmation && (
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                disabled={executingCmd}
                onClick={handleConfirmSmartCommand}
                className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold flex items-center gap-2 transition-colors disabled:opacity-60"
              >
                {executingCmd ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>{t.common.confirm}</span>
              </button>
              <button
                type="button"
                onClick={() => setCommandResult(null)}
                className="px-4 py-2.5 rounded-xl glass-subtle text-sm font-semibold"
              >
                {t.common.cancel}
              </button>
            </div>
          )}
        </motion.div>
      )}

      {/* Multi-Customer Editable Confirmation Drafts */}
      {drafts.length > 0 && !processing && (
        <div className="space-y-4">
          {drafts.length > 1 && unsavedCount > 1 && (
            <div className="glass-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                {unsavedCount} customer bills extracted — review and confirm
              </p>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmAll}
                className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold flex items-center gap-2 transition-colors disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Confirm All ({unsavedCount})</span>
              </button>
            </div>
          )}

          {drafts.map((draft, draftIdx) => {
            const amountDue = Math.max(0, Number((draft.total - draft.amountPaid).toFixed(2)));
            return (
              <motion.form
                key={draft.id}
                onSubmit={(e) => handleConfirmSingle(e, draftIdx)}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={`glass-surface rounded-3xl p-5 sm:p-6 space-y-5 ${
                  draft.saved ? 'opacity-70 ring-1 ring-emerald-500/40' : 'ring-2 ring-brand-500/40'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-black/5 dark:border-white/10">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-brand-600 dark:text-brand-400" />
                      <span>
                        {t.voice.confirmScreenTitle}
                        {drafts.length > 1 ? ` (${draftIdx + 1}/${drafts.length})` : ''}
                      </span>
                    </h2>
                    <p className="text-xs text-amber-600 dark:text-amber-400 font-medium mt-0.5">
                      {t.voice.neverAutoSaves}
                    </p>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-semibold ${
                      result?.demo_mode
                        ? 'bg-amber-100/80 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        : 'bg-emerald-100/80 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    }`}
                  >
                    {result?.demo_mode ? t.common.demoMode : t.common.liveAi}
                  </span>
                </div>

                {draftIdx === 0 && result?.transcription && (
                  <div className="p-3.5 rounded-xl glass-subtle">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                      {t.voice.transcriptionPreview}
                    </p>
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                      “{result.transcription}”
                    </p>
                  </div>
                )}

                {(draft.needsClarification || (draftIdx === 0 && result?.warnings?.length)) && (
                  <div className="p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/70 text-amber-800 dark:text-amber-200 text-sm flex items-start gap-2.5">
                    <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      {draft.clarificationMessage && (
                        <p className="font-semibold">{draft.clarificationMessage}</p>
                      )}
                      {draftIdx === 0 &&
                        result?.warnings?.map((w, i) => (
                          <p key={i} className="text-xs">
                            • {w}
                          </p>
                        ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      {t.voice.customerName}
                    </label>
                    <input
                      type="text"
                      required
                      disabled={draft.saved}
                      value={draft.customerName}
                      onChange={(e) =>
                        updateDraft(draftIdx, (prev) => ({
                          ...prev,
                          customerName: e.target.value,
                          customerId: null,
                        }))
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm outline-none focus:ring-2 focus:ring-brand-500/40"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      {t.voice.selectExisting}
                    </label>
                    <select
                      disabled={draft.saved}
                      value={draft.customerId ?? ''}
                      onChange={(e) => {
                        const cid = e.target.value ? Number(e.target.value) : null;
                        const found = customers.find((c) => c.id === cid);
                        updateDraft(draftIdx, (prev) => ({
                          ...prev,
                          customerId: cid,
                          customerName: found ? found.name : prev.customerName,
                        }));
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm outline-none focus:ring-2 focus:ring-brand-500/40"
                    >
                      <option value="">-- {t.voice.selectExisting} --</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} {c.phone ? `(${c.phone})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Smart Customer Recognition Suggestions */}
                {draft.customerMatches.length > 0 && !draft.saved && (
                  <div className="p-3 rounded-xl glass-subtle space-y-2">
                    <p className="text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                      <span>Matching existing customers:</span>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {draft.customerMatches.map((m) => {
                        const selected = draft.customerId === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() =>
                              updateDraft(draftIdx, (prev) => ({
                                ...prev,
                                customerId: m.id,
                                customerName: m.name,
                              }))
                            }
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors tabular-nums ${
                              selected
                                ? 'bg-brand-600 text-white'
                                : 'glass-surface text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {m.name}
                            {m.phone ? ` • ${m.phone}` : ''} (Due:{' '}
                            {formatCurrency(m.outstanding_balance)})
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      {t.voice.items}
                    </h3>
                    {!draft.saved && (
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft(draftIdx, (prev) => ({
                            ...prev,
                            items: [
                              ...prev.items,
                              { product_name: '', quantity: 1, unit: 'piece', unit_price: 0, subtotal: 0 },
                            ],
                          }))
                        }
                        className="px-3 py-1.5 rounded-xl glass-subtle text-brand-600 dark:text-brand-400 text-xs font-semibold flex items-center gap-1 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {t.voice.addItem}
                      </button>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    {draft.items.map((item, itemIdx) => (
                      <div
                        key={itemIdx}
                        className="grid grid-cols-12 gap-2 p-3 rounded-2xl glass-subtle items-end"
                      >
                        <div className="col-span-12 sm:col-span-4">
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            {t.voice.productName}
                          </label>
                          <input
                            type="text"
                            required
                            disabled={draft.saved}
                            value={item.product_name}
                            onChange={(e) =>
                              handleItemChange(draftIdx, itemIdx, 'product_name', e.target.value)
                            }
                            className="w-full px-3 py-2 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-black/10 dark:border-white/10 text-sm outline-none"
                          />
                        </div>
                        <div className="col-span-4 sm:col-span-2">
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            {t.voice.qty}
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            disabled={draft.saved}
                            value={item.quantity}
                            onChange={(e) =>
                              handleItemChange(
                                draftIdx,
                                itemIdx,
                                'quantity',
                                Number(e.target.value)
                              )
                            }
                            className="w-full px-2.5 py-2 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-black/10 dark:border-white/10 text-sm tabular-nums outline-none"
                          />
                        </div>
                        <div className="col-span-4 sm:col-span-2">
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            {t.voice.unit}
                          </label>
                          <select
                            disabled={draft.saved}
                            value={item.unit}
                            onChange={(e) =>
                              handleItemChange(draftIdx, itemIdx, 'unit', e.target.value)
                            }
                            className="w-full px-2 py-2 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-black/10 dark:border-white/10 text-sm outline-none"
                          >
                            {UNITS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="col-span-4 sm:col-span-2">
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            {t.voice.unitPrice}
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            disabled={draft.saved}
                            value={item.unit_price}
                            onChange={(e) =>
                              handleItemChange(
                                draftIdx,
                                itemIdx,
                                'unit_price',
                                Number(e.target.value)
                              )
                            }
                            className="w-full px-2.5 py-2 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-black/10 dark:border-white/10 text-sm tabular-nums outline-none"
                          />
                        </div>
                        <div className="col-span-10 sm:col-span-1">
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            {t.voice.subtotal}
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            disabled={draft.saved}
                            value={item.subtotal}
                            onChange={(e) =>
                              handleItemChange(
                                draftIdx,
                                itemIdx,
                                'subtotal',
                                Number(e.target.value)
                              )
                            }
                            className="w-full px-2 py-2 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-black/10 dark:border-white/10 text-sm font-semibold tabular-nums outline-none"
                          />
                        </div>
                        <div className="col-span-2 sm:col-span-1 flex justify-end">
                          {!draft.saved && (
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft(draftIdx, (prev) => {
                                  const nextItems = prev.items.filter((_, i) => i !== itemIdx);
                                  const sum = nextItems.reduce(
                                    (acc, it) => acc + (Number(it.subtotal) || 0),
                                    0
                                  );
                                  return {
                                    ...prev,
                                    items: nextItems,
                                    total: sum,
                                    amountPaid:
                                      prev.paymentStatus === 'paid' ? sum : prev.amountPaid,
                                  };
                                })
                              }
                              className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                              aria-label="Remove item"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-black/5 dark:border-white/10">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      {t.voice.totalAmount} (₹)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      disabled={draft.saved}
                      value={draft.total}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        updateDraft(draftIdx, (prev) => ({
                          ...prev,
                          total: val,
                          amountPaid: prev.paymentStatus === 'paid' ? val : prev.amountPaid,
                        }));
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl glass-subtle font-semibold text-base tabular-nums outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      {t.voice.paymentStatus}
                    </label>
                    <select
                      disabled={draft.saved}
                      value={draft.paymentStatus}
                      onChange={(e) => {
                        const st = e.target.value as PaymentStatus;
                        updateDraft(draftIdx, (prev) => ({
                          ...prev,
                          paymentStatus: st,
                          amountPaid: st === 'paid' ? prev.total : st === 'unpaid' ? 0 : prev.amountPaid,
                        }));
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm font-semibold outline-none"
                    >
                      <option value="paid">{t.common.paid}</option>
                      <option value="partial">{t.common.partial}</option>
                      <option value="unpaid">{t.common.unpaid}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      {t.voice.amountPaid}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max={draft.total}
                      disabled={draft.saved}
                      value={draft.amountPaid}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        updateDraft(draftIdx, (prev) => ({
                          ...prev,
                          amountPaid: val,
                          paymentStatus:
                            val >= prev.total ? 'paid' : val <= 0 ? 'unpaid' : 'partial',
                        }));
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm font-semibold tabular-nums outline-none"
                    />
                  </div>

                  <div className="p-3 rounded-xl bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-800/70 flex flex-col justify-center">
                    <span className="text-xs font-medium text-rose-700 dark:text-rose-300">
                      {t.voice.amountDue}
                    </span>
                    <span className="text-lg font-semibold text-rose-700 dark:text-rose-300 tabular-nums">
                      {formatCurrency(amountDue)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  {draft.saved ? (
                    <div className="flex-1 py-3 px-5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold text-sm flex items-center justify-center gap-2">
                      <CheckCircle2 className="w-5 h-5" />
                      <span>{t.voice.savedSuccess}</span>
                    </div>
                  ) : (
                    <>
                      <button
                        type="submit"
                        disabled={saving}
                        className="flex-1 py-3.5 px-6 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm shadow-soft flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                      >
                        {saving ? (
                          <Loader2 className="w-5 h-5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-5 h-5" />
                        )}
                        <span>{t.voice.confirmAndSave}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDrafts((prev) => prev.filter((_, i) => i !== draftIdx))
                        }
                        className="px-6 py-3.5 rounded-2xl glass-subtle text-slate-700 dark:text-slate-200 font-semibold text-sm transition-colors"
                      >
                        {t.common.cancel}
                      </button>
                    </>
                  )}
                </div>
              </motion.form>
            );
          })}
        </div>
      )}

      <div className="glass-surface rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <History className="w-5 h-5 text-brand-600 dark:text-brand-400" />
          <h2 className="font-semibold text-slate-900 dark:text-white">{t.voice.historyTitle}</h2>
        </div>
        {history.length === 0 ? (
          <p className="text-sm text-slate-500 py-4 text-center">{t.common.noData}</p>
        ) : (
          <div className="space-y-2.5">
            {history.slice(0, 10).map((rec) => (
              <div
                key={rec.id}
                className="p-3.5 rounded-xl glass-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <p className="text-sm text-slate-800 dark:text-slate-200 font-medium">
                  “{rec.transcription}”
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  {rec.demo_mode && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100/80 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                      {t.common.demoMode}
                    </span>
                  )}
                  <span className="text-xs text-slate-400 tabular-nums">
                    {formatDateTime(rec.created_at)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
