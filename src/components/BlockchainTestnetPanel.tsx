import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  Link2,
  Loader2,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Wallet,
  XCircle
} from 'lucide-react';
import {
  BlockchainStatusResponse,
  BlockchainTestnetService,
  CardanoReceiptRecord,
  CardanoTargetItem,
  LifecycleStatus,
  MidnightProofRecord,
  MidnightTargetItem
} from '../services/blockchainTestnetService';

const STATUS_BADGE_MAP: Record<LifecycleStatus, { label: string; classes: string }> = {
  not_started: {
    label: 'Not Started',
    classes: 'text-[#5C6355]'
  },
  pending: {
    label: 'Pending Verification',
    classes: 'text-amber-800'
  },
  confirmed: {
    label: 'Confirmed (Testnet)',
    classes: 'text-emerald-800'
  },
  failed: {
    label: 'Failed',
    classes: 'text-rose-800'
  }
};

export const BlockchainTestnetPanel: React.FC = () => {
  const [statusData, setStatusData] = useState<BlockchainStatusResponse | null>(null);
  const [cardanoTargets, setCardanoTargets] = useState<CardanoTargetItem[]>([]);
  const [cardanoReceipts, setCardanoReceipts] = useState<CardanoReceiptRecord[]>([]);
  const [midnightTargets, setMidnightTargets] = useState<MidnightTargetItem[]>([]);
  const [midnightProofs, setMidnightProofs] = useState<MidnightProofRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [panelError, setPanelError] = useState<string | null>(null);

  // Cardano form state (completely separate from Midnight)
  const [selectedCardanoKey, setSelectedCardanoKey] = useState<string>('');
  const [cardanoTxInput, setCardanoTxInput] = useState<string>('');
  const [cardanoBusy, setCardanoBusy] = useState(false);
  const [cardanoFeedback, setCardanoFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [cip30Info, setCip30Info] = useState<{ walletName: string; networkId: number; testnetOnlyVerified: boolean } | null>(null);
  const [cip30Api, setCip30Api] = useState<any>(null);
  const [cip30Error, setCip30Error] = useState<string | null>(null);

  // Midnight form state (completely separate from Cardano)
  const [selectedMidnightKey, setSelectedMidnightKey] = useState<string>('');
  const [midnightTxInput, setMidnightTxInput] = useState<string>('');
  const [midnightBusy, setMidnightBusy] = useState(false);
  const [midnightFeedback, setMidnightFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setPanelError(null);
    try {
      const [status, cTargets, cReceipts, mTargets, mProofs] = await Promise.all([
        BlockchainTestnetService.fetchStatus(),
        BlockchainTestnetService.fetchCardanoTargets(),
        BlockchainTestnetService.fetchCardanoReceipts(),
        BlockchainTestnetService.fetchMidnightTargets(),
        BlockchainTestnetService.fetchMidnightProofs()
      ]);

      setStatusData(status);

      const combinedCardanoTargets = [...(cTargets.orders || []), ...(cTargets.products || [])];
      setCardanoTargets(combinedCardanoTargets);
      if (combinedCardanoTargets.length > 0 && !selectedCardanoKey) {
        setSelectedCardanoKey(`${combinedCardanoTargets[0].actionType}:${combinedCardanoTargets[0].recordId}`);
      }
      setCardanoReceipts(cReceipts.receipts || []);

      const combinedMidnightTargets = [...(mTargets.stores || []), ...(mTargets.providers || [])];
      setMidnightTargets(combinedMidnightTargets);
      if (combinedMidnightTargets.length > 0 && !selectedMidnightKey) {
        setSelectedMidnightKey(`${combinedMidnightTargets[0].subjectType}:${combinedMidnightTargets[0].subjectId}`);
      }
      setMidnightProofs(mProofs.proofs || []);
    } catch (err: any) {
      setPanelError(err?.message || 'Could not load Web3 Testnet prototype status.');
    } finally {
      setLoading(false);
    }
  }, [selectedCardanoKey, selectedMidnightKey]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const selectedCardanoTarget = cardanoTargets.find(
    (t) => `${t.actionType}:${t.recordId}` === selectedCardanoKey
  ) || null;

  const selectedMidnightTarget = midnightTargets.find(
    (t) => `${t.subjectType}:${t.subjectId}` === selectedMidnightKey
  ) || null;

  const handleCheckCip30TestnetWallet = async () => {
    setCip30Error(null);
    setCip30Info(null);
    const cardanoWin = (window as any)?.cardano;
    if (!cardanoWin || typeof cardanoWin !== 'object') {
      setCip30Error('No CIP-30 Cardano wallet extension detected in this browser. Install Lace/Eternl and switch it to Preprod Testnet.');
      return;
    }

    const candidates = ['lace', 'eternl', 'nami', 'vespr', 'flint'].filter((k) => cardanoWin[k]?.enable);
    const detectedKey = candidates[0] || Object.keys(cardanoWin).find((k) => cardanoWin[k]?.enable);
    if (!detectedKey) {
      setCip30Error('No enabled CIP-30 wallet API was found.');
      return;
    }

    try {
      const api = await cardanoWin[detectedKey].enable();
      const networkId = Number(await api.getNetworkId());
      if (networkId !== 0) {
        setCip30Api(null);
        setCip30Error(
          `Blocked: Connected "${detectedKey}" wallet is on Cardano Mainnet (networkId=${networkId}). Switch the wallet extension to Preprod/Preview Testnet (networkId=0).`
        );
        return;
      }
      setCip30Api(api);
      setCip30Info({
        walletName: cardanoWin[detectedKey]?.name || detectedKey,
        networkId,
        testnetOnlyVerified: true
      });
    } catch (err: any) {
      setCip30Api(null);
      setCip30Error(err?.message || 'Wallet connection declined or unavailable.');
    }
  };

  const handleRecordCardanoReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCardanoTarget) return;
    setCardanoBusy(true);
    setCardanoFeedback(null);
    try {
      const res = await BlockchainTestnetService.recordCardanoReceipt({
        actionType: selectedCardanoTarget.actionType,
        recordId: selectedCardanoTarget.recordId,
        ...(cardanoTxInput.trim() ? { txHash: cardanoTxInput.trim().toLowerCase() } : {})
      });
      setCardanoTxInput('');
      setCardanoFeedback({
        type: 'success',
        text: res.idempotentReplay
          ? `Idempotent receipt returned (${res.receipt.status}).`
          : `Cardano testnet receipt recorded with status "${res.receipt.status}".`
      });
      await loadAll();
    } catch (err: any) {
      setCardanoFeedback({ type: 'error', text: err?.message || 'Failed recording Cardano testnet receipt.' });
    } finally {
      setCardanoBusy(false);
    }
  };

  const handleVerifyCardanoReceipt = async (receipt: CardanoReceiptRecord) => {
    setCardanoBusy(true);
    setCardanoFeedback(null);
    try {
      const res = await BlockchainTestnetService.verifyCardanoReceipt(receipt.id);
      setCardanoFeedback({
        type: 'success',
        text: `Cardano ${receipt.network} verification status: "${res.receipt.status}" (${res.receipt.confirmations}/${res.receipt.required_confirmations} confirmations).`
      });
      await loadAll();
    } catch (err: any) {
      setCardanoFeedback({ type: 'error', text: err?.message || 'Verification failed.' });
    } finally {
      setCardanoBusy(false);
    }
  };

  const handleRecordMidnightProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMidnightTarget) return;
    setMidnightBusy(true);
    setMidnightFeedback(null);
    try {
      const res = await BlockchainTestnetService.recordMidnightProof({
        subjectType: selectedMidnightTarget.subjectType,
        subjectId: selectedMidnightTarget.subjectId,
        predicateName: selectedMidnightTarget.predicateName,
        ...(midnightTxInput.trim() ? { txHash: midnightTxInput.trim().toLowerCase() } : {})
      });
      setMidnightTxInput('');
      setMidnightFeedback({
        type: 'success',
        text: res.idempotentReplay
          ? `Idempotent Midnight proof returned (${res.proof.status}).`
          : `Midnight testnet proof recorded with status "${res.proof.status}".`
      });
      await loadAll();
    } catch (err: any) {
      setMidnightFeedback({ type: 'error', text: err?.message || 'Failed recording Midnight testnet proof.' });
    } finally {
      setMidnightBusy(false);
    }
  };

  const handleVerifyMidnightProof = async (proof: MidnightProofRecord) => {
    setMidnightBusy(true);
    setMidnightFeedback(null);
    try {
      const res = await BlockchainTestnetService.verifyMidnightProof(proof.id);
      setMidnightFeedback({
        type: 'success',
        text: `Midnight ${proof.network} verification status: "${res.proof.status}".`
      });
      await loadAll();
    } catch (err: any) {
      setMidnightFeedback({ type: 'error', text: err?.message || 'Midnight verification failed.' });
    } finally {
      setMidnightBusy(false);
    }
  };

  const cardanoStatus = statusData?.cardano;
  const midnightStatus = statusData?.midnight;
  const migrationMissing = Boolean(
    statusData &&
      (statusData.tables.cardano_testnet_receipts.missing || statusData.tables.midnight_testnet_proofs.missing)
  );

  return (
    <div className="space-y-5 text-[#31372B]">
      {/* Top Testnet Safety Banner */}
      <div className="rounded-2xl bg-amber-50/75 backdrop-blur-xl shadow-[0_12px_28px_-12px_rgba(180,83,9,0.18),inset_0_1px_0_rgba(255,255,255,0.7)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-700" />
            <span>Testnet / No Real Value &mdash; Isolated Experimental Prototype</span>
          </div>
          <p className="text-xs text-amber-900/90 max-w-3xl leading-relaxed">
            Cardano (Preprod/Preview) and Midnight (Testnet) run as independent, feature-flagged prototypes restricted to Master Admin diagnostics. All Findora orders, inventory, prices, partner applications, and PII remain strictly in Supabase. No mainnet keys, seed phrases, or real funds are supported.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="min-h-[38px] px-3.5 py-2 glass-btn-secondary rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer shrink-0 disabled:opacity-60 whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Testnet Status</span>
        </button>
      </div>

      {panelError && (
        <div role="alert" className="rounded-xl bg-rose-50/85 px-4 py-3 text-xs text-rose-800 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{panelError}</span>
        </div>
      )}

      {migrationMissing && (
        <div className="rounded-2xl glass-surface p-4 flex items-start gap-3 text-xs text-[#31372B]">
          <Database className="w-4 h-4 text-[#C93B2B] mt-0.5 shrink-0" />
          <div className="space-y-1">
            <div className="font-bold">Supabase Migration Required for Persistence</div>
            <p className="text-[#5C6355]">
              Apply <code className="px-1.5 py-0.5 bg-[#FAF7EE]/85 rounded font-mono text-[11px]">{statusData?.migrationFile}</code> in Supabase SQL Editor to persist Cardano testnet receipts and Midnight testnet proofs.
            </p>
          </div>
        </div>
      )}

      {/* Two Completely Independent Blockchain Columns */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* CARDANO TESTNET ADAPTER CARD */}
        <section className="findora-glass rounded-2xl overflow-hidden flex flex-col">
          <div className="p-5 bg-[#FAF7EE]/50 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <Link2 className="w-4 h-4 text-[#C93B2B]" />
                <h2 className="font-editorial text-base font-semibold text-[#31372B]">
                  Cardano Testnet Receipts
                </h2>
                <span className="text-xs font-medium text-[#C93B2B]">
                  · {cardanoStatus?.network || 'preprod'} testnet
                </span>
              </div>
              <span
                className={`text-xs font-semibold ${
                  cardanoStatus?.ready
                    ? 'text-emerald-800'
                    : cardanoStatus?.enabled
                    ? 'text-amber-800'
                    : 'text-[#5C6355]'
                }`}
              >
                {cardanoStatus?.ready
                  ? `Ready (${cardanoStatus.provider})`
                  : cardanoStatus?.enabled
                  ? 'Config Needed'
                  : 'Feature Flag Disabled'}
              </span>
            </div>
            <p className="text-xs text-[#5C6355] leading-relaxed">
              Anchors a non-PII SHA-256 order or product commitment on Cardano {cardanoStatus?.network || 'preprod'} and requires both live block confirmations (<span className="tabular-nums">{cardanoStatus?.requiredConfirmations ?? 2}</span> required) and on-chain commitment verification before marking the receipt <span className="font-mono font-semibold text-[#31372B]">confirmed</span>. Never marks orders paid on its own.
            </p>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C6355]">
              <span className={cardanoStatus?.verifySupported ? 'text-emerald-800 font-medium' : 'text-[#5C6355]'}>
                Verification: {cardanoStatus?.verifySupported ? `Ready (${cardanoStatus.provider})` : 'Config Needed'}
              </span>
              <span aria-hidden="true">·</span>
              <span className={cardanoStatus?.submitSupported ? 'text-emerald-800 font-medium' : 'text-[#5C6355]'}>
                In-App Tx Submission: {cardanoStatus?.submitSupported ? 'Ready' : 'Disabled (builder required)'}
              </span>
            </div>
          </div>

          <div className="p-5 space-y-5 flex-1">
            {/* Configuration / Missing Setup Box */}
            {(!cardanoStatus?.ready || cardanoStatus?.configError) && (
              <div className="rounded-2xl glass-surface p-4 space-y-2 text-xs">
                <div className="font-bold text-[#31372B]">
                  {cardanoStatus?.configError ? 'Configuration Guard Triggered' : 'Cardano Testnet Setup Checklist'}
                </div>
                {cardanoStatus?.configError && (
                  <p className="text-rose-700 font-medium">{cardanoStatus.configError}</p>
                )}
                {cardanoStatus?.missingConfig && cardanoStatus.missingConfig.length > 0 && (
                  <div className="text-[#5C6355]">
                    Missing server env: <span className="font-mono text-[#31372B]">{cardanoStatus.missingConfig.join(', ')}</span>
                  </div>
                )}
                <ul className="list-disc pl-4 space-y-1 text-[#5C6355]">
                  {(cardanoStatus?.setupInstructions || []).map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* CIP-30 Testnet Wallet Connect + Real Tx Sign/Submit */}
            <div className="rounded-2xl glass-surface p-3.5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-[#31372B] flex items-center gap-1.5">
                    <Wallet className="w-3.5 h-3.5 text-[#C93B2B]" />
                    <span>CIP-30 Testnet Wallet &amp; Transaction Signing</span>
                  </div>
                  <p className="text-[11px] text-[#5C6355]">
                  Verifies the browser wallet is on Cardano Testnet (<code className="font-mono">networkId = 0</code>). Mainnet wallets are rejected.
                  </p>
                  {cip30Info && (
                    <p className="text-[11px] font-semibold text-emerald-700">
                      Connected &ldquo;{cip30Info.walletName}&rdquo; on Testnet (networkId={cip30Info.networkId})
                    </p>
                  )}
                  {cip30Error && <p className="text-[11px] font-medium text-rose-700">{cip30Error}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => void handleCheckCip30TestnetWallet()}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl glass-btn-secondary text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                >
                  {cip30Info ? 'Re-Check CIP-30 Wallet' : 'Connect CIP-30 Testnet'}
                </button>
              </div>

              {cip30Api && selectedCardanoTarget && (
                <div className="pt-2 text-[11px] text-[#5C6355]">
                  Wallet network verified. Submit a properly constructed testnet transaction with an external Cardano tool, then paste its transaction hash below. In-app transaction building/submission is not available yet.
                </div>
              )}
            </div>

            {/* Record / Verify Form */}
            <form onSubmit={handleRecordCardanoReceipt} className="space-y-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#31372B]">
                  Findora Order / Product Target (Supabase Source)
                </label>
                <select
                  value={selectedCardanoKey}
                  onChange={(e) => setSelectedCardanoKey(e.target.value)}
                  disabled={cardanoTargets.length === 0}
                  className="w-full px-3 py-2 glass-input rounded-xl text-xs text-[#31372B]"
                >
                  {cardanoTargets.length === 0 ? (
                    <option value="">No orders or products available yet</option>
                  ) : (
                    cardanoTargets.map((t) => (
                      <option key={`${t.actionType}:${t.recordId}`} value={`${t.actionType}:${t.recordId}`}>
                        [{t.actionType === 'order_receipt' ? 'Order' : 'Product'}] {t.label} &mdash; {t.summary}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {selectedCardanoTarget && (
                <div className="rounded-xl glass-surface p-3 space-y-1 text-[11px]">
                  <div className="font-semibold text-[#31372B]">Non-PII On-Chain Commitment (SHA-256, CIP-20 Label 674)</div>
                  <div className="font-mono text-[#C93B2B] break-all">{selectedCardanoTarget.commitmentHash}</div>
                  <div className="text-[#5C6355]">Derived strictly from opaque record ID &mdash; zero names, emails, or addresses.</div>
                </div>
              )}

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#31372B]">
                  Preprod/Preview Tx Hash (Optional &mdash; 64-hex live verification)
                </label>
                <input
                  type="text"
                  value={cardanoTxInput}
                  onChange={(e) => setCardanoTxInput(e.target.value)}
                  placeholder="Paste real Cardano Preprod/Preview txHash (leave blank to stage not_started commitment)"
                  disabled={!cardanoStatus?.ready || cardanoBusy}
                  className="w-full px-3 py-2 glass-input rounded-xl text-xs font-mono text-[#31372B] disabled:opacity-60"
                />
              </div>

              {cardanoFeedback && (
                <div
                  className={`rounded-xl px-3 py-2 text-xs ${
                    cardanoFeedback.type === 'success'
                      ? 'bg-emerald-50/85 text-emerald-900'
                      : 'bg-rose-50/85 text-rose-800'
                  }`}
                >
                  {cardanoFeedback.text}
                </div>
              )}

              <button
                type="submit"
                disabled={!cardanoStatus?.ready || !selectedCardanoTarget || cardanoBusy}
                className="w-full min-h-[40px] px-4 py-2 findora-btn-coral disabled:opacity-50 rounded-xl text-xs font-bold cursor-pointer disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
              >
                {cardanoBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {!cardanoStatus?.enabled
                    ? 'Disabled (Enable FEATURE_CARDANO_TESTNET=true)'
                    : !cardanoStatus?.ready
                    ? 'Disabled Until Provider Config Ready'
                    : cardanoTxInput.trim()
                    ? 'Verify & Record Testnet Receipt'
                    : 'Stage Non-PII Receipt Commitment'}
                </span>
              </button>
            </form>

            {/* Recorded Cardano Receipts */}
            <div className="space-y-2 pt-3">
              <div className="text-xs font-bold text-[#31372B] tabular-nums">
                Recorded Cardano Testnet Receipts ({cardanoReceipts.length})
              </div>
              {cardanoReceipts.length === 0 ? (
                <p className="text-xs text-[#5C6355]">No Cardano testnet receipts recorded yet.</p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {cardanoReceipts.map((r) => {
                    const badge = STATUS_BADGE_MAP[r.status] || STATUS_BADGE_MAP.not_started;
                    return (
                      <div key={r.id} className="p-3 rounded-xl bg-[#FAF7EE]/45 space-y-1.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-[#31372B]">
                            {r.action_type === 'order_receipt' ? 'Order' : 'Product'}:{' '}
                            <span className="font-mono">{r.record_id.slice(0, 12)}</span>
                          </span>
                          <span className={`text-xs font-semibold ${badge.classes}`}>
                            {badge.label}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#5C6355] font-mono break-all">
                          Commitment: {r.commitment_hash}
                        </div>
                        {r.tx_hash && (
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="font-mono text-[#31372B] tabular-nums">
                              Tx: {r.tx_hash.slice(0, 16)}... ({r.confirmations}/{r.required_confirmations} confs)
                            </span>
                            {r.explorer_url && (
                              <a
                                href={r.explorer_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#C93B2B] font-semibold hover:underline"
                              >
                                <span>Explorer</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        )}
                        {r.error_message && (
                          <div className="text-[11px] text-amber-800">{r.error_message}</div>
                        )}
                        {r.status !== 'confirmed' && r.tx_hash && cardanoStatus?.ready && (
                          <button
                            type="button"
                            disabled={cardanoBusy}
                            onClick={() => void handleVerifyCardanoReceipt(r)}
                            className="px-2.5 py-1 rounded-lg glass-btn-secondary text-[11px] font-semibold cursor-pointer"
                          >
                            Re-Verify on {r.network}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* MIDNIGHT TESTNET ADAPTER CARD */}
        <section className="findora-glass rounded-2xl overflow-hidden flex flex-col">
          <div className="p-5 bg-[#FAF7EE]/50 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <Lock className="w-4 h-4 text-[#C93B2B]" />
                <h2 className="font-editorial text-base font-semibold text-[#31372B]">
                  Midnight Privacy-Preserving Verification
                </h2>
                <span className="text-xs font-medium text-[#C93B2B]">
                  · {midnightStatus?.network || 'preprod'} testnet
                </span>
              </div>
              <span
                className={`text-xs font-semibold ${
                  midnightStatus?.ready
                    ? 'text-emerald-800'
                    : midnightStatus?.enabled
                    ? 'text-amber-800'
                    : 'text-[#5C6355]'
                }`}
              >
                {midnightStatus?.ready
                  ? 'Ready'
                  : midnightStatus?.enabled
                  ? 'Endpoints Needed'
                  : 'Feature Flag Disabled'}
              </span>
            </div>
            <p className="text-xs text-[#5C6355] leading-relaxed">
              {midnightStatus?.scopeSummary ||
                'Computes zero-PII eligibility commitments, checks Midnight Proof Server health, and verifies externally submitted Midnight Testnet proof transactions on the Indexer.'}{' '}
              <span className="font-semibold text-[#31372B]">Not real-world KYC and never overrides Supabase/Master Admin approvals.</span>
            </p>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C6355]">
              <span className={midnightStatus?.proofServerHealthSupported ? 'text-emerald-800 font-medium' : 'text-[#5C6355]'}>
                Proof Server /health: {midnightStatus?.proofServerHealthSupported ? 'Configured' : 'Endpoints Needed'}
              </span>
              <span aria-hidden="true">·</span>
              <span className={midnightStatus?.indexerVerificationSupported ? 'text-emerald-800 font-medium' : 'text-[#5C6355]'}>
                Indexer Tx Verification: {midnightStatus?.indexerVerificationSupported ? 'Configured' : 'Endpoints Needed'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-800 font-medium">
                ZK Proof Gen &amp; Compact Submit: SDK/Circuit Not Installed
              </span>
            </div>
          </div>

          <div className="p-5 space-y-5 flex-1">
            {/* Configuration / Missing Setup Box */}
            {(!midnightStatus?.ready || midnightStatus?.configError) && (
              <div className="rounded-2xl glass-surface p-4 space-y-2 text-xs">
                <div className="font-bold text-[#31372B]">
                  {midnightStatus?.configError ? 'Configuration Guard Triggered' : 'Midnight Testnet Setup Checklist'}
                </div>
                {midnightStatus?.configError && (
                  <p className="text-rose-700 font-medium">{midnightStatus.configError}</p>
                )}
                {midnightStatus?.missingConfig && midnightStatus.missingConfig.length > 0 && (
                  <div className="text-[#5C6355]">
                    Missing server env: <span className="font-mono text-[#31372B]">{midnightStatus.missingConfig.join(', ')}</span>
                  </div>
                )}
                <ul className="list-disc pl-4 space-y-1 text-[#5C6355]">
                  {(midnightStatus?.setupInstructions || []).map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Zero-PII Witness Inspection */}
            <form onSubmit={handleRecordMidnightProof} className="space-y-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#31372B]">
                  Approved Findora Partner (Supabase Source of Truth)
                </label>
                <select
                  value={selectedMidnightKey}
                  onChange={(e) => setSelectedMidnightKey(e.target.value)}
                  disabled={midnightTargets.length === 0}
                  className="w-full px-3 py-2 glass-input rounded-xl text-xs text-[#31372B]"
                >
                  {midnightTargets.length === 0 ? (
                    <option value="">No approved stores or providers found yet</option>
                  ) : (
                    midnightTargets.map((t) => (
                      <option key={`${t.subjectType}:${t.subjectId}`} value={`${t.subjectType}:${t.subjectId}`}>
                        [{t.subjectType === 'store' ? 'Store' : t.categorySlug}] {t.displayLabel} (Approved)
                      </option>
                    ))
                  )}
                </select>
              </div>

              {selectedMidnightTarget && (
                <div className="rounded-xl glass-surface p-3 space-y-1.5 text-[11px]">
                  <div className="font-semibold text-[#31372B] flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#C93B2B]" />
                    <span>Zero-PII Eligibility Witness Preview</span>
                  </div>
                  <div className="font-mono text-[#C93B2B] break-all">
                    Commitment: {selectedMidnightTarget.commitmentHash}
                  </div>
                  <div className="font-mono text-[#5C6355] break-all">
                    Nullifier: {selectedMidnightTarget.nullifierHash}
                  </div>
                  <div className="text-[#5C6355]">
                    Inputs: <code className="font-mono">{`{ subjectType: "${selectedMidnightTarget.subjectType}", predicate: "${selectedMidnightTarget.predicateName}", isApproved: true, categorySlug: "${selectedMidnightTarget.categorySlug}" }`}</code>. Zero emails, phones, owner names, or addresses.
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#31372B]">
                  Midnight Testnet Proof Tx Hash (Optional &mdash; 64-hex Indexer verification)
                </label>
                <input
                  type="text"
                  value={midnightTxInput}
                  onChange={(e) => setMidnightTxInput(e.target.value)}
                  placeholder="Paste Midnight Testnet txHash from external Compact verifier submission"
                  disabled={!midnightStatus?.ready || midnightBusy}
                  className="w-full px-3 py-2 glass-input rounded-xl text-xs font-mono text-[#31372B] disabled:opacity-60"
                />
              </div>

              {midnightFeedback && (
                <div
                  className={`rounded-xl px-3 py-2 text-xs ${
                    midnightFeedback.type === 'success'
                      ? 'bg-emerald-50/85 text-emerald-900'
                      : 'bg-rose-50/85 text-rose-800'
                  }`}
                >
                  {midnightFeedback.text}
                </div>
              )}

              <button
                type="submit"
                disabled={!midnightStatus?.ready || !selectedMidnightTarget || midnightBusy}
                className="w-full min-h-[40px] px-4 py-2 findora-btn-obsidian disabled:opacity-50 rounded-xl text-xs font-bold cursor-pointer disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
              >
                {midnightBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {!midnightStatus?.enabled
                    ? 'Disabled (Enable FEATURE_MIDNIGHT_TESTNET=true)'
                    : !midnightStatus?.ready
                    ? 'Disabled Until Proof Server & Indexer Configured'
                    : midnightTxInput.trim()
                    ? 'Verify Proof Tx on Midnight Indexer'
                    : 'Run Proof Server Health & Contract Check'}
                </span>
              </button>
            </form>

            {/* Recorded Midnight Proofs */}
            <div className="space-y-2 pt-3">
              <div className="text-xs font-bold text-[#31372B] tabular-nums">
                Recorded Midnight Testnet Proofs ({midnightProofs.length})
              </div>
              {midnightProofs.length === 0 ? (
                <p className="text-xs text-[#5C6355]">No Midnight testnet proofs recorded yet.</p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {midnightProofs.map((p) => {
                    const badge = STATUS_BADGE_MAP[p.status] || STATUS_BADGE_MAP.not_started;
                    return (
                      <div key={p.id} className="p-3 rounded-xl bg-[#FAF7EE]/45 space-y-1.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-[#31372B]">
                            {p.subject_type === 'store' ? 'Store' : 'Provider'}:{' '}
                            <span className="font-mono">{p.subject_id.slice(0, 12)}</span>
                          </span>
                          <span className={`text-xs font-semibold ${badge.classes}`}>
                            {badge.label}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#5C6355] font-mono break-all">
                          Commitment: {p.commitment_hash}
                        </div>
                        {p.proof_reference && (
                          <div className="text-[11px] text-[#31372B] font-mono">
                            Proof Ref: {p.proof_reference}
                          </div>
                        )}
                        {p.error_message && (
                          <div className="text-[11px] text-amber-800">{p.error_message}</div>
                        )}
                        {p.status !== 'confirmed' && midnightStatus?.ready && (
                          <button
                            type="button"
                            disabled={midnightBusy}
                            onClick={() => void handleVerifyMidnightProof(p)}
                            className="px-2.5 py-1 rounded-lg glass-btn-secondary text-[11px] font-semibold cursor-pointer"
                          >
                            Re-Verify on Midnight {p.network}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
