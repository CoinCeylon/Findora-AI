import crypto from 'crypto';

export type MidnightTestnetNetwork = 'preprod' | 'preview';
export type MidnightSubjectType = 'store' | 'service_provider';
export type MidnightPredicateName = 'approved_partner_eligibility' | 'approved_store_ownership';
export type MidnightProofStatus = 'not_started' | 'pending' | 'confirmed' | 'failed';

export interface MidnightAdapterStatus {
  chain: 'midnight';
  testnetOnly: true;
  label: 'TESTNET / NO REAL VALUE';
  mode: 'connectivity_and_indexer_verification';
  scopeSummary: string;
  nonKycNotice: string;
  enabled: boolean;
  ready: boolean;
  network: MidnightTestnetNetwork | 'invalid';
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

export interface MidnightEligibilityWitness {
  subjectType: MidnightSubjectType;
  subjectId: string;
  predicateName: MidnightPredicateName;
  isApproved: boolean;
  categorySlug: string;
}

export interface MidnightVerificationResult {
  status: MidnightProofStatus;
  proofReference: string | null;
  txHash: string | null;
  contractAddress: string | null;
  verifierEndpoint: string | null;
  errorMessage: string | null;
}

const HASH_64_REGEX = /^[a-f0-9]{64}$/;
const EMAIL_LIKE_REGEX = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const PHONE_LIKE_REGEX = /^\+?[0-9][0-9\s\-().]{6,18}[0-9]$/;
const FORBIDDEN_PII_FIELDS = new Set([
  'email',
  'contactemail',
  'contact_email',
  'phone',
  'contactphone',
  'contact_phone',
  'mobile',
  'whatsapp',
  'address',
  'physicaladdress',
  'physical_address',
  'formattedaddress',
  'formatted_address',
  'street',
  'fullname',
  'full_name',
  'ownername',
  'owner_name',
  'customername',
  'customer_name',
  'nic',
  'passport',
  'license',
  'dob',
  'health',
  'ssn',
  'taxid',
  'tax_id'
]);

const inspectNoPiiValue = (val: any, path: string, seen: WeakSet<object>) => {
  if (val === null || val === undefined) return;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (EMAIL_LIKE_REGEX.test(trimmed)) {
      throw new Error(`Privacy guard blocked email-like value in Midnight payload field "${path}".`);
    }
    if (PHONE_LIKE_REGEX.test(trimmed)) {
      throw new Error(`Privacy guard blocked phone-like value in Midnight payload field "${path}".`);
    }
    return;
  }
  if (Array.isArray(val)) {
    val.forEach((item, idx) => inspectNoPiiValue(item, `${path}[${idx}]`, seen));
    return;
  }
  if (typeof val === 'object') {
    if (seen.has(val)) return;
    seen.add(val);
    for (const key of Object.keys(val)) {
      const lowerKey = key.toLowerCase();
      if (FORBIDDEN_PII_FIELDS.has(lowerKey)) {
        throw new Error(`Privacy guard blocked forbidden PII field "${key}" from Midnight payload.`);
      }
      inspectNoPiiValue(val[key], path ? `${path}.${key}` : key, seen);
    }
  }
};

export const assertNoPiiInMidnightPayload = (payload: Record<string, any>) => {
  if (!payload || typeof payload !== 'object') return;
  inspectNoPiiValue(payload, '', new WeakSet());
};

export const computeMidnightNonPiiCommitment = (witness: MidnightEligibilityWitness): {
  commitmentHash: string;
  nullifierHash: string;
} => {
  assertNoPiiInMidnightPayload(witness as unknown as Record<string, any>);
  const cleanId = String(witness.subjectId || '').trim();
  const cleanCat = String(witness.categorySlug || 'general')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_');

  if (!cleanId) {
    throw new Error('Midnight witness requires an opaque non-PII subjectId.');
  }

  const preimage = JSON.stringify({
    domain: 'findora-midnight-eligibility-v1',
    subjectType: witness.subjectType,
    subjectId: cleanId,
    predicateName: witness.predicateName,
    isApproved: Boolean(witness.isApproved),
    categorySlug: cleanCat
  });

  const commitmentHash = crypto.createHash('sha256').update(preimage, 'utf8').digest('hex');
  const nullifierHash = crypto
    .createHash('sha256')
    .update(`nullifier:${witness.predicateName}:${cleanId}`, 'utf8')
    .digest('hex');

  return { commitmentHash, nullifierHash };
};

export const buildMidnightDeterministicIdempotencyKey = (params: {
  network: MidnightTestnetNetwork;
  subjectType: MidnightSubjectType;
  subjectId: string;
  predicateName: MidnightPredicateName;
}): string => {
  return `midnight:${params.network}:${params.subjectType}:${String(params.subjectId || '').trim()}:${params.predicateName}`;
};

const isValidHttpUrl = (raw: string): boolean => {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

export const getMidnightConfigStatus = (): {
  status: MidnightAdapterStatus;
  indexerUrl: string;
  indexerApiKey: string;
  proofServerUrl: string;
  nodeRpcUrl: string;
  contractAddress: string;
} => {
  const enabled = String(process.env.FEATURE_MIDNIGHT_TESTNET || '').trim().toLowerCase() === 'true';
  const rawNetwork = String(process.env.MIDNIGHT_NETWORK || '').trim().toLowerCase();
  const indexerUrl = String(process.env.MIDNIGHT_INDEXER_URL || '').trim();
  const indexerApiKey = String(process.env.MIDNIGHT_INDEXER_API_KEY || '').trim();
  const proofServerUrl = String(process.env.MIDNIGHT_PROOF_SERVER_URL || '').trim();
  const nodeRpcUrl = String(process.env.MIDNIGHT_NODE_RPC_URL || '').trim();
  const contractAddress = String(process.env.MIDNIGHT_CONTRACT_ADDRESS || '').trim();

  let network: MidnightTestnetNetwork | 'invalid' = 'invalid';
  let configError: string | null = null;
  if (rawNetwork === 'preprod' || rawNetwork === 'preview') {
    network = rawNetwork;
  } else {
    network = 'invalid';
    configError = `Unsupported MIDNIGHT_NETWORK "${rawNetwork || '(empty)'}". Choose "preprod" or "preview"; mainnet is blocked.`;
  }

  for (const urlVal of [indexerUrl, proofServerUrl, nodeRpcUrl]) {
    if (urlVal && /mainnet/i.test(urlVal)) {
      configError = 'Mainnet Midnight endpoints are strictly prohibited. Use Midnight testnet endpoints only.';
    } else if (urlVal && !isValidHttpUrl(urlVal)) {
      configError = `Invalid Midnight URL "${urlVal}". Configure a valid http/https testnet endpoint.`;
    }
  }

  if (contractAddress && (/mainnet/i.test(contractAddress) || /^mn_addr1/i.test(contractAddress))) {
    configError = 'Mainnet Midnight contract addresses are strictly prohibited. Configure a testnet contract address only.';
  }

  const missingConfig: string[] = [];
  if (!enabled) missingConfig.push('FEATURE_MIDNIGHT_TESTNET="true"');
  if (network === 'invalid') missingConfig.push('MIDNIGHT_NETWORK="preprod" (or "preview")');
  if (!indexerUrl) missingConfig.push('MIDNIGHT_INDEXER_URL');
  if (!proofServerUrl) missingConfig.push('MIDNIGHT_PROOF_SERVER_URL');
  if (!contractAddress) missingConfig.push('MIDNIGHT_CONTRACT_ADDRESS');

  const proofServerHealthSupported = Boolean(
    enabled && !configError && network !== 'invalid' && proofServerUrl
  );
  const indexerVerificationSupported = Boolean(
    enabled && !configError && network !== 'invalid' && indexerUrl && contractAddress
  );
  const ready = Boolean(proofServerHealthSupported && indexerVerificationSupported);

  return {
    status: {
      chain: 'midnight',
      testnetOnly: true,
      label: 'TESTNET / NO REAL VALUE',
      mode: 'connectivity_and_indexer_verification',
      scopeSummary:
        'Computes deterministic zero-PII commitments, verifies Midnight Proof Server (/health), and verifies externally submitted proof transaction hashes on the Midnight Testnet Indexer. In-app ZK proof generation and Compact contract submission are not installed (no @midnight-ntwrk/* SDK / compiled circuit).',
      nonKycNotice:
        'Testnet prototype only. Demonstrates privacy-preserving eligibility commitments without exposing PII. Does NOT perform real KYC or bypass Master Admin approval.',
      enabled,
      ready,
      network,
      explorerBaseUrl: 'https://www.midnightexplorer.com',
      indexerConfigured: Boolean(indexerUrl),
      proofServerConfigured: Boolean(proofServerUrl),
      contractConfigured: Boolean(contractAddress),
      proofServerHealthSupported,
      indexerVerificationSupported,
      proofGenerationSupported: false,
      contractSubmissionSupported: false,
      missingConfig,
      configError,
      setupInstructions: [
        'Set FEATURE_MIDNIGHT_TESTNET="true" and MIDNIGHT_NETWORK="preprod" or "preview" in the server environment.',
        'Configure the matching Midnight Preprod/Preview GraphQL indexer, proof server, and node RPC endpoints. Keep any provider token server-side.',
        'Deploy the Findora Compact eligibility verifier contract to that same test network and set MIDNIGHT_CONTRACT_ADDRESS.',
        'Note: To generate ZK proofs directly in Node/browser, install official @midnight-ntwrk/* SDK packages and compile a .compact circuit; this prototype verifies Proof Server health and Indexer contract/tx status.'
      ]
    },
    indexerUrl,
    indexerApiKey,
    proofServerUrl,
    nodeRpcUrl,
    contractAddress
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

export const checkMidnightTestnetHealthAndVerify = async (params: {
  commitmentHash: string;
  nullifierHash: string;
  subjectType: MidnightSubjectType;
  predicateName: MidnightPredicateName;
  txHash?: string | null;
  proofReference?: string | null;
}): Promise<MidnightVerificationResult> => {
  const { status, indexerUrl, indexerApiKey, proofServerUrl, contractAddress } = getMidnightConfigStatus();
  if (!status.enabled) {
    return {
      status: 'not_started',
      proofReference: null,
      txHash: null,
      contractAddress: null,
      verifierEndpoint: null,
      errorMessage: 'Midnight testnet prototype is disabled (FEATURE_MIDNIGHT_TESTNET is not enabled).'
    };
  }
  if (status.configError || !status.ready) {
    return {
      status: 'not_started',
      proofReference: null,
      txHash: null,
      contractAddress: contractAddress || null,
      verifierEndpoint: indexerUrl || null,
      errorMessage:
        status.configError ||
        `Midnight testnet health/indexer verification is disabled until required endpoints are configured: ${status.missingConfig.join(', ')}.`
    };
  }

  // 1. Verify Proof Server health
  const cleanProofBase = proofServerUrl.replace(/\/+$/, '');
  try {
    const psResp = await fetchWithTimeout(`${cleanProofBase}/health`, { method: 'GET' }, 8000);
    if (!psResp.ok) {
      return {
        status: 'failed',
        proofReference: params.proofReference || null,
        txHash: params.txHash || null,
        contractAddress,
        verifierEndpoint: cleanProofBase,
        errorMessage: `Midnight Proof Server returned HTTP ${psResp.status} on /health.`
      };
    }
  } catch (err: any) {
    return {
      status: 'failed',
      proofReference: params.proofReference || null,
      txHash: params.txHash || null,
      contractAddress,
      verifierEndpoint: cleanProofBase,
      errorMessage: `Cannot reach configured Midnight Proof Server (${cleanProofBase}): ${err?.message || 'Connection failed'}`
    };
  }

  // 2. Verify contract & optional tx hash on Midnight Testnet Indexer GraphQL API
  const cleanTxHash = params.txHash ? String(params.txHash).trim().toLowerCase() : null;
  if (cleanTxHash && !HASH_64_REGEX.test(cleanTxHash)) {
    return {
      status: 'failed',
      proofReference: params.proofReference || null,
      txHash: null,
      contractAddress,
      verifierEndpoint: indexerUrl,
      errorMessage: 'Invalid Midnight transaction hash format (expected 64-character hex).'
    };
  }

  try {
    const query = cleanTxHash
      ? `query VerifyMidnightTx($hash: String!, $address: String!) {
          transactions(offset: { hash: $hash }) {
            hash
            block { height hash }
            contractActions { address __typename }
          }
          contractAction(address: $address) {
            __typename
          }
        }`
      : `query VerifyMidnightContract($address: String!) {
          block { height hash }
          contractAction(address: $address) {
            __typename
          }
        }`;

    const gqlResp = await fetchWithTimeout(
      indexerUrl,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(indexerApiKey ? { project_id: indexerApiKey } : {})
        },
        body: JSON.stringify({
          query,
          variables: cleanTxHash ? { hash: cleanTxHash, address: contractAddress } : { address: contractAddress }
        })
      },
      10000
    );

    if (gqlResp.status === 429) {
      return {
        status: 'pending',
        proofReference: params.proofReference || null,
        txHash: cleanTxHash,
        contractAddress,
        verifierEndpoint: indexerUrl,
        errorMessage: 'Midnight Testnet Indexer rate limit reached (HTTP 429). Please retry shortly.'
      };
    }

    if (!gqlResp.ok) {
      return {
        status: 'failed',
        proofReference: params.proofReference || null,
        txHash: cleanTxHash,
        contractAddress,
        verifierEndpoint: indexerUrl,
        errorMessage: `Midnight Testnet Indexer returned HTTP ${gqlResp.status}.`
      };
    }

    const gqlBody: any = await gqlResp.json().catch(() => null);
    if (!gqlBody || (Array.isArray(gqlBody.errors) && gqlBody.errors.length > 0)) {
      const msg = gqlBody?.errors?.[0]?.message || 'GraphQL error from Midnight Testnet Indexer.';
      return {
        status: 'failed',
        proofReference: params.proofReference || null,
        txHash: cleanTxHash,
        contractAddress,
        verifierEndpoint: indexerUrl,
        errorMessage: `Midnight Testnet Indexer error: ${msg}`
      };
    }

    const contractAction = gqlBody?.data?.contractAction;
    if (!contractAction) {
      return {
        status: 'failed',
        proofReference: params.proofReference || null,
        txHash: cleanTxHash,
        contractAddress,
        verifierEndpoint: indexerUrl,
        errorMessage: `Deployed contract ${contractAddress} was not found on Midnight Testnet Indexer.`
      };
    }

    if (!cleanTxHash) {
      // Contract & Proof Server verified online, awaiting real externally submitted Midnight testnet proof tx
      return {
        status: 'pending',
        proofReference: params.proofReference || null,
        txHash: null,
        contractAddress,
        verifierEndpoint: indexerUrl,
        errorMessage:
          'Proof Server (/health) and Compact Contract verified online. In-app ZK submission is not installed; paste a submitted Midnight Testnet proof txHash to verify on-chain confirmation.'
      };
    }

    const txs = Array.isArray(gqlBody?.data?.transactions) ? gqlBody.data.transactions : [];
    const matchedTx = txs.find((t: any) => String(t?.hash || '').toLowerCase() === cleanTxHash);
    if (!matchedTx || !matchedTx.block?.height) {
      return {
        status: 'pending',
        proofReference: params.proofReference || null,
        txHash: cleanTxHash,
        contractAddress,
        verifierEndpoint: indexerUrl,
        errorMessage: 'Transaction not yet confirmed in a finalized Midnight Testnet block.'
      };
    }

    const txContractActions = Array.isArray(matchedTx.contractActions) ? matchedTx.contractActions : null;
    if (!txContractActions || txContractActions.length === 0) {
      return {
        status: 'pending',
        proofReference: params.proofReference || null,
        txHash: cleanTxHash,
        contractAddress,
        verifierEndpoint: indexerUrl,
        errorMessage: 'The indexer has not exposed contract actions for this transaction yet; contract invocation cannot be verified.'
      };
    }
    if (!txContractActions.some((a: any) => String(a?.address || '').toLowerCase() === contractAddress.toLowerCase())) {
      return {
        status: 'failed',
        proofReference: params.proofReference || null,
        txHash: cleanTxHash,
        contractAddress,
        verifierEndpoint: indexerUrl,
        errorMessage: `Transaction ${cleanTxHash} did not invoke configured contract ${contractAddress}.`
      };
    }

    return {
      status: 'confirmed',
      proofReference: params.proofReference || `midnight:${networkFromEnv()}:${matchedTx.block.height}:${cleanTxHash.slice(0, 12)}`,
      txHash: cleanTxHash,
      contractAddress,
      verifierEndpoint: indexerUrl,
      errorMessage: null
    };
  } catch (err: any) {
    return {
      status: 'failed',
      proofReference: params.proofReference || null,
      txHash: cleanTxHash,
      contractAddress,
      verifierEndpoint: indexerUrl,
      errorMessage: `Midnight Testnet Indexer request failed: ${err?.message || 'Connection failed'}`
    };
  }
};

function networkFromEnv(): string {
  const n = String(process.env.MIDNIGHT_NETWORK || 'preprod').trim().toLowerCase();
  return n === 'preview' ? 'preview' : 'preprod';
}
