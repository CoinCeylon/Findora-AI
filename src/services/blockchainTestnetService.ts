import { getSupabaseClient } from '../utils/supabaseClient';

export type LifecycleStatus = 'not_started' | 'pending' | 'confirmed' | 'failed';

export interface CardanoChainStatus {
  chain: 'cardano';
  testnetOnly: true;
  label: 'TESTNET / NO REAL VALUE';
  enabled: boolean;
  ready: boolean;
  network: 'preprod' | 'preview' | 'invalid';
  provider: 'blockfrost' | 'koios';
  requiredConfirmations: number;
  explorerBaseUrl: string;
  submitSupported: boolean;
  verifySupported: boolean;
  missingConfig: string[];
  configError: string | null;
  setupInstructions: string[];
}

export interface MidnightChainStatus {
  chain: 'midnight';
  testnetOnly: true;
  label: 'TESTNET / NO REAL VALUE';
  mode: 'connectivity_and_indexer_verification';
  scopeSummary: string;
  nonKycNotice: string;
  enabled: boolean;
  ready: boolean;
  network: 'testnet' | 'devnet' | 'invalid';
  explorerBaseUrl: string;
  indexerConfigured: boolean;
  proofServerConfigured: boolean;
  contractConfigured: boolean;
  proofServerHealthSupported: boolean;
  indexerVerificationSupported: boolean;
  proofGenerationSupported: boolean;
  contractSubmissionSupported: boolean;
  missingConfig: string[];
  configError: string | null;
  setupInstructions: string[];
}

export interface BlockchainStatusResponse {
  success: boolean;
  testnetOnly: true;
  migrationFile: string;
  tables: {
    cardano_testnet_receipts: { ok: boolean; missing: boolean; error: string | null };
    midnight_testnet_proofs: { ok: boolean; missing: boolean; error: string | null };
  };
  cardano: CardanoChainStatus;
  midnight: MidnightChainStatus;
}

export interface CardanoTargetItem {
  actionType: 'order_receipt' | 'product_provenance';
  recordId: string;
  label: string;
  summary: string;
  commitmentHash: string;
  createdAt: string;
}

export interface CardanoReceiptRecord {
  id: string;
  idempotency_key: string;
  network: 'preprod' | 'preview';
  action_type: 'order_receipt' | 'product_provenance';
  record_id: string;
  commitment_hash: string;
  metadata_label: number;
  tx_hash: string | null;
  status: LifecycleStatus;
  confirmations: number;
  required_confirmations: number;
  block_height: number | null;
  explorer_url: string | null;
  provider_name: string | null;
  error_message: string | null;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MidnightTargetItem {
  subjectType: 'store' | 'service_provider';
  subjectId: string;
  predicateName: 'approved_partner_eligibility' | 'approved_store_ownership';
  displayLabel: string;
  categorySlug: string;
  isApproved: boolean;
  commitmentHash: string;
  nullifierHash: string;
}

export interface MidnightProofRecord {
  id: string;
  idempotency_key: string;
  network: 'testnet' | 'devnet';
  subject_type: 'store' | 'service_provider';
  subject_id: string;
  predicate_name: 'approved_partner_eligibility' | 'approved_store_ownership';
  commitment_hash: string;
  nullifier_hash: string | null;
  proof_reference: string | null;
  tx_hash: string | null;
  contract_address: string | null;
  status: LifecycleStatus;
  verifier_endpoint: string | null;
  error_message: string | null;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
}

const getAuthHeaders = async (): Promise<Record<string, string>> => {
  const client = getSupabaseClient();
  const { data } = client ? await client.auth.getSession() : { data: { session: null } };
  return {
    'Content-Type': 'application/json',
    ...(data.session?.access_token ? { Authorization: `Bearer ${data.session.access_token}` } : {})
  };
};

const parseJsonOrThrow = async <T = any>(res: Response): Promise<T> => {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (HTTP ${res.status})`);
  }
  return data as T;
};

export const BlockchainTestnetService = {
  async fetchStatus(): Promise<BlockchainStatusResponse> {
    const res = await fetch('/api/blockchain/status', {
      headers: await getAuthHeaders(),
      cache: 'no-store'
    });
    return parseJsonOrThrow<BlockchainStatusResponse>(res);
  },

  async fetchCardanoTargets(): Promise<{ orders: CardanoTargetItem[]; products: CardanoTargetItem[] }> {
    const res = await fetch('/api/blockchain/cardano/targets', {
      headers: await getAuthHeaders(),
      cache: 'no-store'
    });
    return parseJsonOrThrow(res);
  },

  async fetchCardanoReceipts(): Promise<{ tablesReady: boolean; receipts: CardanoReceiptRecord[]; migrationRequired?: string }> {
    const res = await fetch('/api/blockchain/cardano/receipts', {
      headers: await getAuthHeaders(),
      cache: 'no-store'
    });
    return parseJsonOrThrow(res);
  },

  async recordCardanoReceipt(params: {
    actionType: 'order_receipt' | 'product_provenance';
    recordId: string;
    txHash?: string;
    signedTxHex?: string;
    idempotencyKey?: string;
  }): Promise<{ receipt: CardanoReceiptRecord; idempotentReplay?: boolean }> {
    const res = await fetch('/api/blockchain/cardano/receipts', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(params)
    });
    return parseJsonOrThrow(res);
  },

  async verifyCardanoReceipt(id: string, txHash?: string): Promise<{ receipt: CardanoReceiptRecord; commitmentMatchedOnChain?: boolean | null }> {
    const res = await fetch(`/api/blockchain/cardano/receipts/${encodeURIComponent(id)}/verify`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(txHash ? { txHash } : {})
    });
    return parseJsonOrThrow(res);
  },

  async fetchMidnightTargets(): Promise<{ stores: MidnightTargetItem[]; providers: MidnightTargetItem[] }> {
    const res = await fetch('/api/blockchain/midnight/targets', {
      headers: await getAuthHeaders(),
      cache: 'no-store'
    });
    return parseJsonOrThrow(res);
  },

  async fetchMidnightProofs(): Promise<{ tablesReady: boolean; proofs: MidnightProofRecord[]; migrationRequired?: string }> {
    const res = await fetch('/api/blockchain/midnight/proofs', {
      headers: await getAuthHeaders(),
      cache: 'no-store'
    });
    return parseJsonOrThrow(res);
  },

  async recordMidnightProof(params: {
    subjectType: 'store' | 'service_provider';
    subjectId: string;
    predicateName: 'approved_partner_eligibility' | 'approved_store_ownership';
    txHash?: string;
    proofReference?: string;
    idempotencyKey?: string;
  }): Promise<{ proof: MidnightProofRecord; idempotentReplay?: boolean }> {
    const res = await fetch('/api/blockchain/midnight/proofs', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(params)
    });
    return parseJsonOrThrow(res);
  },

  async verifyMidnightProof(id: string, txHash?: string): Promise<{ proof: MidnightProofRecord }> {
    const res = await fetch(`/api/blockchain/midnight/proofs/${encodeURIComponent(id)}/verify`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(txHash ? { txHash } : {})
    });
    return parseJsonOrThrow(res);
  }
};
