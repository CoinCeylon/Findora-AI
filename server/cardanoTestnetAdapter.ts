import crypto from 'crypto';

export type CardanoTestnetNetwork = 'preprod' | 'preview';
export type CardanoProviderKind = 'blockfrost' | 'koios';
export type CardanoActionType = 'order_receipt' | 'product_provenance';
export type CardanoReceiptStatus = 'not_started' | 'pending' | 'confirmed' | 'failed';

export interface CardanoAdapterStatus {
  chain: 'cardano';
  testnetOnly: true;
  label: 'TESTNET / NO REAL VALUE';
  enabled: boolean;
  ready: boolean;
  network: CardanoTestnetNetwork | 'invalid';
  provider: CardanoProviderKind;
  requiredConfirmations: number;
  explorerBaseUrl: string;
  submitSupported: boolean;
  verifySupported: boolean;
  missingConfig: string[];
  configError: string | null;
  setupInstructions: string[];
}

export interface CardanoVerificationResult {
  found: boolean;
  status: CardanoReceiptStatus;
  confirmations: number;
  requiredConfirmations: number;
  blockHeight: number | null;
  blockHash: string | null;
  slotNo: number | null;
  explorerUrl: string | null;
  providerName: CardanoProviderKind;
  commitmentMatchedOnChain: boolean | null;
  errorMessage: string | null;
}

const CARDANO_TX_HASH_REGEX = /^[a-f0-9]{64}$/;
const CARDANO_SIGNED_CBOR_REGEX = /^[a-f0-9]{64,}$/;
const EMAIL_LIKE_REGEX = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;

const BLOCKFROST_BASE_URLS: Record<CardanoTestnetNetwork, string> = {
  preprod: 'https://cardano-preprod.blockfrost.io/api/v0',
  preview: 'https://cardano-preview.blockfrost.io/api/v0'
};

const KOIOS_BASE_URLS: Record<CardanoTestnetNetwork, string> = {
  preprod: 'https://preprod.koios.rest/api/v1',
  preview: 'https://preview.koios.rest/api/v1'
};

const EXPLORER_BASE_URLS: Record<CardanoTestnetNetwork, string> = {
  preprod: 'https://preprod.cardanoscan.io',
  preview: 'https://preview.cardanoscan.io'
};

/** CIP-20 commitment verification must inspect label 674's `msg` payload,
 * never substring-search serialized metadata (which can match unrelated fields). */
const getCip20Messages = (metadata: any): string[] => {
  const rows = Array.isArray(metadata)
    ? metadata
    : metadata && typeof metadata === 'object'
      ? Object.entries(metadata).map(([label, value]) => ({ label, json_metadata: value }))
      : [];
  const label674 = rows.find((row: any) => String(row?.label ?? row?.key ?? '') === '674');
  const payload = label674?.json_metadata ?? label674?.metadata ?? label674?.value;
  const messages = payload && typeof payload === 'object' ? payload.msg : null;
  return Array.isArray(messages) ? messages.filter((value: any) => typeof value === 'string') : [];
};

const matchesCip20Commitment = (metadata: any, expectedHash: string): boolean =>
  getCip20Messages(metadata).some((message) => message === expectedHash.toLowerCase());

export const isValidCardanoTxHash = (value: string): boolean => {
  return CARDANO_TX_HASH_REGEX.test(String(value || '').trim().toLowerCase());
};

export const getCardanoExplorerTxUrl = (network: CardanoTestnetNetwork, txHash: string): string => {
  const cleanHash = String(txHash || '').trim().toLowerCase();
  return `${EXPLORER_BASE_URLS[network]}/transaction/${cleanHash}`;
};

export const computeCardanoNonPiiCommitment = (params: {
  network: CardanoTestnetNetwork;
  actionType: CardanoActionType;
  recordId: string;
}): string => {
  const cleanId = String(params.recordId || '').trim();
  if (!cleanId || EMAIL_LIKE_REGEX.test(cleanId)) {
    throw new Error('Cardano commitment rejected: recordId must be an opaque non-PII identifier.');
  }
  const canonical = `findora:cardano:${params.network}:${params.actionType}:${cleanId}`;
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
};

export const buildCardanoDeterministicIdempotencyKey = (params: {
  network: CardanoTestnetNetwork;
  actionType: CardanoActionType;
  recordId: string;
}): string => {
  const cleanId = String(params.recordId || '').trim();
  return `cardano:${params.network}:${params.actionType}:${cleanId}`;
};

export const getCardanoConfigStatus = (): {
  status: CardanoAdapterStatus;
  blockfrostKey: string;
  koiosKey: string;
  submitApiUrl: string;
} => {
  const enabled = String(process.env.FEATURE_CARDANO_TESTNET || '').trim().toLowerCase() === 'true';
  const rawNetwork = String(process.env.CARDANO_NETWORK || 'preprod').trim().toLowerCase();
  const providerRaw = String(process.env.CARDANO_PROVIDER || 'blockfrost').trim().toLowerCase();
  const provider: CardanoProviderKind = providerRaw === 'koios' ? 'koios' : 'blockfrost';
  const reqConfParsed = parseInt(String(process.env.CARDANO_REQUIRED_CONFIRMATIONS || '2'), 10);
  const requiredConfirmations = Number.isFinite(reqConfParsed) && reqConfParsed >= 1 && reqConfParsed <= 20 ? reqConfParsed : 2;

  let network: CardanoTestnetNetwork | 'invalid' = 'preprod';
  let configError: string | null = null;
  if (rawNetwork === 'preprod' || rawNetwork === 'preview') {
    network = rawNetwork;
  } else {
    network = 'invalid';
    configError = `Unsupported CARDANO_NETWORK "${rawNetwork}". Only "preprod" or "preview" testnets are permitted; mainnet is strictly blocked.`;
  }

  const envBlockfrostKey = (
    (network === 'preview' ? process.env.BLOCKFROST_PREVIEW_API_KEY : process.env.BLOCKFROST_PREPROD_API_KEY) ||
    process.env.BLOCKFROST_API_KEY ||
    ''
  ).trim();
  const koiosKey = String(process.env.KOIOS_API_KEY || '').trim();
  const submitApiUrl = String(process.env.CARDANO_SUBMIT_API_URL || '').trim();

  if (envBlockfrostKey && envBlockfrostKey.toLowerCase().startsWith('mainnet')) {
    configError = 'Mainnet Blockfrost API keys are blocked. Configure a Preprod or Preview testnet project key only.';
  }

  if (submitApiUrl && /mainnet/i.test(submitApiUrl)) {
    configError = 'Mainnet submit API URLs are blocked. Use a Preprod or Preview testnet endpoint only.';
  }

  const missingConfig: string[] = [];
  if (!enabled) {
    missingConfig.push('FEATURE_CARDANO_TESTNET="true"');
  }
  if (network === 'invalid') {
    missingConfig.push('CARDANO_NETWORK="preprod" (or "preview")');
  }
  if (provider === 'blockfrost' && !envBlockfrostKey) {
    missingConfig.push(network === 'preview' ? 'BLOCKFROST_API_KEY (or BLOCKFROST_PREVIEW_API_KEY)' : 'BLOCKFROST_API_KEY (or BLOCKFROST_PREPROD_API_KEY)');
  }

  const verifySupported = Boolean(
    enabled &&
      !configError &&
      network !== 'invalid' &&
      (provider === 'koios' || Boolean(envBlockfrostKey))
  );
  // CIP-30 signTx returns a witness set, not the complete transaction CBOR
  // expected by Blockfrost /tx/submit. Keep arbitrary CBOR submission disabled
  // until the app has a real transaction builder and witness assembly flow.
  const submitSupported = false;

  const explorerBaseUrl = network === 'invalid' ? EXPLORER_BASE_URLS.preprod : EXPLORER_BASE_URLS[network];

  const setupInstructions = [
    'Set FEATURE_CARDANO_TESTNET="true" and CARDANO_NETWORK="preprod" (or "preview") in server environment.',
    provider === 'blockfrost'
      ? 'Provision a free Blockfrost Preprod or Preview project key at blockfrost.io and set BLOCKFROST_API_KEY (server-only, never VITE_*).'
      : 'Using Koios public testnet query API for verification. In-app transaction building/submission is not available.',
    'Use an externally built and submitted Preprod/Preview transaction, then paste its real transaction hash for verification. The app does not assemble or submit wallet-signed transactions yet.'
  ];

  return {
    status: {
      chain: 'cardano',
      testnetOnly: true,
      label: 'TESTNET / NO REAL VALUE',
      enabled,
      ready: verifySupported,
      network,
      provider,
      requiredConfirmations,
      explorerBaseUrl,
      submitSupported,
      verifySupported,
      missingConfig,
      configError,
      setupInstructions
    },
    blockfrostKey: envBlockfrostKey,
    koiosKey,
    submitApiUrl
  };
};

const fetchWithTimeout = async (url: string, init: RequestInit, timeoutMs = 10000): Promise<globalThis.Response> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

export const submitSignedCardanoTestnetTx = async (params: {
  signedTxHex: string;
}): Promise<{ ok: boolean; txHash?: string; statusCode?: number; error?: string }> => {
  const { status, blockfrostKey, submitApiUrl } = getCardanoConfigStatus();
  if (!status.enabled) {
    return {
      ok: false,
      statusCode: 503,
      error: 'Cardano testnet prototype is disabled (FEATURE_CARDANO_TESTNET is not enabled).'
    };
  }
  if (status.configError || status.network === 'invalid') {
    return { ok: false, statusCode: 400, error: status.configError || 'Invalid Cardano testnet configuration.' };
  }
  if (!status.submitSupported) {
    return {
      ok: false,
      statusCode: 503,
      error: 'In-app Cardano submission is disabled until the app can assemble a complete signed transaction. Submit externally and verify using its transaction hash.'
    };
  }

  const cleanHex = String(params.signedTxHex || '').trim().replace(/^0x/i, '').toLowerCase();
  if (!CARDANO_SIGNED_CBOR_REGEX.test(cleanHex) || cleanHex.length % 2 !== 0) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Invalid signed transaction CBOR hex payload.'
    };
  }

  const cborBytes = Buffer.from(cleanHex, 'hex');
  const targetUrl = submitApiUrl || `${BLOCKFROST_BASE_URLS[status.network]}/tx/submit`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/cbor'
  };
  if (!submitApiUrl && blockfrostKey) {
    headers.project_id = blockfrostKey;
  }

  try {
    const resp = await fetchWithTimeout(targetUrl, {
      method: 'POST',
      headers,
      body: cborBytes
    }, 15000);

    const text = await resp.text();
    let parsed: any = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }

    if (!resp.ok) {
      const msg = typeof parsed === 'object' && parsed?.message ? String(parsed.message) : String(parsed || `HTTP ${resp.status}`);
      if (resp.status === 429) {
        return {
          ok: false,
          statusCode: 429,
          error: `Cardano ${status.network} submit rate limit reached (HTTP 429). Please retry in a few seconds.`
        };
      }
      return {
        ok: false,
        statusCode: resp.status === 400 || resp.status === 422 ? 400 : 502,
        error: `Cardano ${status.network} rejected transaction submission: ${msg}`
      };
    }

    const returnedHash = String(typeof parsed === 'string' ? parsed : parsed?.txHash || parsed?.hash || '')
      .replace(/"/g, '')
      .trim()
      .toLowerCase();

    if (!isValidCardanoTxHash(returnedHash)) {
      return {
        ok: false,
        statusCode: 502,
        error: 'Cardano testnet submit endpoint did not return a valid 64-character transaction hash.'
      };
    }

    return { ok: true, txHash: returnedHash };
  } catch (err: any) {
    const isTimeout = err?.name === 'AbortError';
    return {
      ok: false,
      statusCode: 504,
      error: isTimeout
        ? `Cardano ${status.network} submit request timed out.`
        : `Failed communicating with Cardano ${status.network} submit API: ${err?.message || 'Unknown error'}`
    };
  }
};

export const verifyCardanoTestnetTransaction = async (params: {
  txHash: string;
  expectedCommitmentHash?: string;
}): Promise<CardanoVerificationResult> => {
  const { status, blockfrostKey, koiosKey } = getCardanoConfigStatus();
  const cleanHash = String(params.txHash || '').trim().toLowerCase();

  if (!status.enabled) {
    throw new Error('Cardano testnet prototype is disabled.');
  }
  if (status.configError || status.network === 'invalid') {
    throw new Error(status.configError || 'Invalid Cardano testnet configuration.');
  }
  if (!isValidCardanoTxHash(cleanHash)) {
    throw new Error('Invalid Cardano transaction hash. Expected a 64-character hexadecimal string.');
  }
  if (!status.verifySupported) {
    throw new Error(`Cardano verification provider is not configured. Missing: ${status.missingConfig.join(', ')}`);
  }

  const network = status.network;
  const explorerUrl = getCardanoExplorerTxUrl(network, cleanHash);

  const resolveVerifiedOutcome = (
    confirmations: number,
    commitmentMatchedOnChain: boolean | null
  ): { finalStatus: CardanoReceiptStatus; errorMessage: string | null } => {
    if (params.expectedCommitmentHash) {
      if (commitmentMatchedOnChain === false) {
        return {
          finalStatus: 'failed',
          errorMessage: 'On-chain transaction metadata does not match the expected non-PII Findora commitment hash.'
        };
      }
      if (commitmentMatchedOnChain === null) {
        return {
          finalStatus: 'pending',
          errorMessage: 'Transaction was found, but on-chain commitment metadata could not be verified yet.'
        };
      }
    }
    if (confirmations >= status.requiredConfirmations) {
      return { finalStatus: 'confirmed', errorMessage: null };
    }
    return { finalStatus: 'pending', errorMessage: null };
  };

  if (status.provider === 'blockfrost') {
    const base = BLOCKFROST_BASE_URLS[network];
    const headers = { project_id: blockfrostKey };

    const txResp = await fetchWithTimeout(`${base}/txs/${cleanHash}`, { headers });
    if (txResp.status === 404) {
      return {
        found: false,
        status: 'pending',
        confirmations: 0,
        requiredConfirmations: status.requiredConfirmations,
        blockHeight: null,
        blockHash: null,
        slotNo: null,
        explorerUrl,
        providerName: 'blockfrost',
        commitmentMatchedOnChain: null,
        errorMessage: `Transaction not yet indexed on Cardano ${network} (mempool or not submitted).`
      };
    }
    if (txResp.status === 429) {
      throw new Error(`Blockfrost ${network} verification rate limit reached (HTTP 429). Please retry shortly.`);
    }
    if (!txResp.ok) {
      const errBody = await txResp.json().catch(() => ({}));
      throw new Error(`Blockfrost ${network} verification failed (HTTP ${txResp.status}): ${errBody?.message || 'Query error'}`);
    }

    const txData: any = await txResp.json();
    const latestResp = await fetchWithTimeout(`${base}/blocks/latest`, { headers });
    if (latestResp.status === 429) {
      throw new Error(`Blockfrost ${network} tip query rate limit reached (HTTP 429). Please retry shortly.`);
    }
    if (!latestResp.ok) {
      throw new Error(`Failed reading latest Cardano ${network} block tip.`);
    }
    const latestBlock: any = await latestResp.json();

    const txBlockHeight = Number(txData?.block_height ?? 0);
    const tipHeight = Number(latestBlock?.height ?? 0);
    const confirmations = txBlockHeight > 0 && tipHeight >= txBlockHeight ? tipHeight - txBlockHeight + 1 : 0;
    const validContract = txData?.valid_contract !== false;

    let commitmentMatchedOnChain: boolean | null = null;
    if (params.expectedCommitmentHash) {
      try {
        const metaResp = await fetchWithTimeout(`${base}/txs/${cleanHash}/metadata`, { headers });
        if (metaResp.status === 404) {
          commitmentMatchedOnChain = false;
        } else if (metaResp.ok) {
          const metaList = await metaResp.json().catch(() => []);
          commitmentMatchedOnChain = matchesCip20Commitment(metaList, params.expectedCommitmentHash);
        } else {
          commitmentMatchedOnChain = null;
        }
      } catch {
        commitmentMatchedOnChain = null;
      }
    }

    if (!validContract) {
      return {
        found: true,
        status: 'failed',
        confirmations,
        requiredConfirmations: status.requiredConfirmations,
        blockHeight: txBlockHeight || null,
        blockHash: txData?.block || null,
        slotNo: Number(txData?.slot || 0) || null,
        explorerUrl,
        providerName: 'blockfrost',
        commitmentMatchedOnChain,
        errorMessage: 'Cardano testnet script validation failed for this transaction.'
      };
    }

    const { finalStatus, errorMessage } = resolveVerifiedOutcome(confirmations, commitmentMatchedOnChain);
    return {
      found: true,
      status: finalStatus,
      confirmations,
      requiredConfirmations: status.requiredConfirmations,
      blockHeight: txBlockHeight || null,
      blockHash: txData?.block || null,
      slotNo: Number(txData?.slot || 0) || null,
      explorerUrl,
      providerName: 'blockfrost',
      commitmentMatchedOnChain,
      errorMessage
    };
  }

  // Koios Testnet Verification Adapter
  const koiosBase = KOIOS_BASE_URLS[network];
  const koiosHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(koiosKey ? { Authorization: `Bearer ${koiosKey}` } : {})
  };
  const [txInfoResp, tipResp] = await Promise.all([
    fetchWithTimeout(`${koiosBase}/tx_info`, {
      method: 'POST',
      headers: koiosHeaders,
      body: JSON.stringify({ _tx_hashes: [cleanHash], _metadata: true })
    }),
    fetchWithTimeout(`${koiosBase}/tip`, { headers: koiosHeaders })
  ]);

  if (txInfoResp.status === 429 || tipResp.status === 429) {
    throw new Error(`Koios ${network} rate limit reached (HTTP 429). Please retry shortly.`);
  }
  if (!txInfoResp.ok) {
    throw new Error(`Koios ${network} tx_info query failed (HTTP ${txInfoResp.status}).`);
  }
  const txRows: any[] = await txInfoResp.json().catch(() => []);
  const txRow = Array.isArray(txRows) && txRows.length > 0 ? txRows[0] : null;
  if (!txRow) {
    return {
      found: false,
      status: 'pending',
      confirmations: 0,
      requiredConfirmations: status.requiredConfirmations,
      blockHeight: null,
      blockHash: null,
      slotNo: null,
      explorerUrl,
      providerName: 'koios',
      commitmentMatchedOnChain: null,
      errorMessage: `Transaction not yet indexed on Cardano ${network} via Koios.`
    };
  }

  const tipRows: any[] = tipResp.ok ? await tipResp.json().catch(() => []) : [];
  const tipHeight = Number(Array.isArray(tipRows) && tipRows[0]?.block_no ? tipRows[0].block_no : 0);
  const txHeight = Number(txRow.block_height || 0);
  const confirmations = txHeight > 0 && tipHeight >= txHeight ? tipHeight - txHeight + 1 : 0;

  let commitmentMatchedOnChain: boolean | null = null;
  if (params.expectedCommitmentHash) {
    if (txRow.metadata && (Array.isArray(txRow.metadata) ? txRow.metadata.length > 0 : Object.keys(txRow.metadata).length > 0)) {
      commitmentMatchedOnChain = matchesCip20Commitment(txRow.metadata, params.expectedCommitmentHash);
    } else {
      commitmentMatchedOnChain = false;
    }
  }

  const { finalStatus, errorMessage } = resolveVerifiedOutcome(confirmations, commitmentMatchedOnChain);
  return {
    found: true,
    status: finalStatus,
    confirmations,
    requiredConfirmations: status.requiredConfirmations,
    blockHeight: txHeight || null,
    blockHash: txRow.block_hash || null,
    slotNo: Number(txRow.absolute_slot || 0) || null,
    explorerUrl,
    providerName: 'koios',
    commitmentMatchedOnChain,
    errorMessage
  };
};
