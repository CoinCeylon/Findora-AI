import type { Express, Request, Response } from 'express';
import {
  buildCardanoDeterministicIdempotencyKey,
  computeCardanoNonPiiCommitment,
  getCardanoConfigStatus,
  getCardanoExplorerTxUrl,
  isValidCardanoTxHash,
  verifyCardanoTestnetTransaction,
  type CardanoActionType,
  type CardanoReceiptStatus
} from './cardanoTestnetAdapter.ts';
import {
  assertNoPiiInMidnightPayload,
  buildMidnightDeterministicIdempotencyKey,
  checkMidnightTestnetHealthAndVerify,
  computeMidnightNonPiiCommitment,
  getMidnightConfigStatus,
  type MidnightPredicateName,
  type MidnightSubjectType
} from './midnightTestnetAdapter.ts';

type MasterAdminAuthResult = {
  ok: boolean;
  userId?: string;
  userEmail?: string;
  user?: any;
  status?: number;
  error?: string;
};

interface BlockchainRoutesDeps {
  getSupabaseAdmin: () => any;
  authorizeMasterAdminRequest: (supabaseAdmin: any, req: Request) => Promise<MasterAdminAuthResult>;
}

const isMissingTableError = (err: any): boolean => {
  const code = String(err?.code || '');
  const msg = String(err?.message || '').toLowerCase();
  return code === 'PGRST205' || code === '42P01' || msg.includes('does not exist') || msg.includes('schema cache');
};

const checkTableAccessible = async (supabaseAdmin: any, table: string) => {
  const { error } = await supabaseAdmin.from(table).select('id').limit(1);
  if (!error) return { ok: true, missing: false, error: null as string | null };
  return {
    ok: false,
    missing: isMissingTableError(error),
    error: String(error?.message || 'Database error')
  };
};

export const registerBlockchainTestnetRoutes = (app: Express, deps: BlockchainRoutesDeps) => {
  const { getSupabaseAdmin, authorizeMasterAdminRequest } = deps;

  const requireAdminContext = async (req: Request, res: Response): Promise<{ supabaseAdmin: any; userId: string } | null> => {
    const supabaseAdmin = getSupabaseAdmin();
    if (!supabaseAdmin) {
      res.status(503).json({ success: false, error: 'Database service unavailable.' });
      return null;
    }
    const auth = await authorizeMasterAdminRequest(supabaseAdmin, req);
    if (!auth.ok || !auth.userId) {
      res.status(auth.status || 401).json({ success: false, error: auth.error || 'Unauthorized' });
      return null;
    }
    return { supabaseAdmin, userId: auth.userId };
  };

  // 1. Safe non-secret status & configuration check (Master Admin only)
  app.get('/api/blockchain/status', async (req: Request, res: Response) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;

    const cardanoCfg = getCardanoConfigStatus();
    const midnightCfg = getMidnightConfigStatus();
    const [cardanoTable, midnightTable] = await Promise.all([
      checkTableAccessible(ctx.supabaseAdmin, 'cardano_testnet_receipts'),
      checkTableAccessible(ctx.supabaseAdmin, 'midnight_testnet_proofs')
    ]);

    return res.json({
      success: true,
      testnetOnly: true,
      migrationFile: 'supabase/migrations/20261128000000_blockchain_testnet_receipts_and_proofs.sql',
      tables: {
        cardano_testnet_receipts: cardanoTable,
        midnight_testnet_proofs: midnightTable
      },
      cardano: cardanoCfg.status,
      midnight: midnightCfg.status
    });
  });

  // =========================================================================
  // CARDANO TESTNET ROUTES (COMPLETELY SEPARATE FROM MIDNIGHT)
  // =========================================================================

  app.get('/api/blockchain/cardano/targets', async (req: Request, res: Response) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;

    try {
      const cardanoCfg = getCardanoConfigStatus();
      const targetNet = cardanoCfg.status.network === 'preview' ? 'preview' : 'preprod';

      const [ordersRes, productsRes] = await Promise.all([
        ctx.supabaseAdmin
          .from('orders')
          .select('id, order_number, total, total_cents, currency, status, created_at')
          .order('created_at', { ascending: false })
          .limit(15),
        ctx.supabaseAdmin
          .from('products')
          .select('id, title, name, created_at')
          .order('created_at', { ascending: false })
          .limit(15)
      ]);

      if (ordersRes.error || productsRes.error) {
        const dbError = ordersRes.error || productsRes.error;
        return res.status(503).json({
          success: false,
          code: String(dbError?.code || 'DATABASE_READ_FAILED'),
          error: `Could not load real Cardano target records from Supabase: ${dbError?.message || 'Database read failed.'}`
        });
      }

      const orders = (!ordersRes.error && Array.isArray(ordersRes.data) ? ordersRes.data : []).map((o: any) => {
        const orderAmount = o.total != null ? Number(o.total) : (Number(o.total_cents || 0) / 100);
        return {
          actionType: 'order_receipt' as CardanoActionType,
          recordId: String(o.id),
          label: o.order_number || `Order ${String(o.id).slice(0, 8)}`,
          summary: `${o.currency || 'LKR'} ${orderAmount.toFixed(2)} • ${o.status || 'pending'}`,
          commitmentHash: computeCardanoNonPiiCommitment({
            network: targetNet,
            actionType: 'order_receipt',
            recordId: String(o.id)
          }),
          createdAt: o.created_at
        };
      });

      const products = (!productsRes.error && Array.isArray(productsRes.data) ? productsRes.data : []).map((p: any) => ({
        actionType: 'product_provenance' as CardanoActionType,
        recordId: String(p.id),
        label: p.title || p.name || `Product ${String(p.id).slice(0, 8)}`,
        summary: 'Product SKU / Provenance Target',
        commitmentHash: computeCardanoNonPiiCommitment({
          network: targetNet,
          actionType: 'product_provenance',
          recordId: String(p.id)
        }),
        createdAt: p.created_at
      }));

      return res.json({ success: true, orders, products });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed loading Cardano testnet targets.' });
    }
  });

  app.get('/api/blockchain/cardano/receipts', async (req: Request, res: Response) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;

    const { data, error } = await ctx.supabaseAdmin
      .from('cardano_testnet_receipts')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      if (isMissingTableError(error)) {
        return res.json({
          success: true,
          tablesReady: false,
          migrationRequired: 'supabase/migrations/20261128000000_blockchain_testnet_receipts_and_proofs.sql',
          receipts: []
        });
      }
      return res.status(500).json({ success: false, error: error.message || 'Failed loading Cardano receipts.' });
    }

    return res.json({ success: true, tablesReady: true, receipts: data || [] });
  });

  app.post('/api/blockchain/cardano/receipts', async (req: Request, res: Response) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;

    const cardanoCfg = getCardanoConfigStatus();
    if (!cardanoCfg.status.enabled) {
      return res.status(503).json({
        success: false,
        code: 'FEATURE_DISABLED',
        error: 'Cardano testnet feature flag (FEATURE_CARDANO_TESTNET) is disabled.',
        cardano: cardanoCfg.status
      });
    }
    if (cardanoCfg.status.configError || cardanoCfg.status.network === 'invalid') {
      return res.status(400).json({
        success: false,
        code: 'INVALID_TESTNET_CONFIG',
        error: cardanoCfg.status.configError || 'Invalid Cardano testnet configuration.'
      });
    }

    const network = cardanoCfg.status.network;
    const actionTypeRaw = String(req.body?.actionType || '').trim();
    const recordId = String(req.body?.recordId || '').trim();
    const submittedTxHash = req.body?.txHash ? String(req.body.txHash).trim().toLowerCase() : null;
    const signedTxHex = req.body?.signedTxHex ? String(req.body.signedTxHex).trim() : null;

    if (signedTxHex) {
      return res.status(400).json({
        success: false,
        code: 'IN_APP_SUBMISSION_UNSUPPORTED',
        error: 'CIP-30 signTx returns a witness set, not the complete transaction required by the submit endpoint. Submit through a transaction builder/wallet flow and provide the real transaction hash for verification.'
      });
    }

    if (actionTypeRaw !== 'order_receipt' && actionTypeRaw !== 'product_provenance') {
      return res.status(400).json({ success: false, error: 'actionType must be "order_receipt" or "product_provenance".' });
    }
    const actionType: CardanoActionType = actionTypeRaw;
    if (!recordId || recordId.length > 120) {
      return res.status(400).json({ success: false, error: 'A valid opaque recordId is required.' });
    }

    let commitmentHash = '';
    try {
      commitmentHash = computeCardanoNonPiiCommitment({ network, actionType, recordId });
    } catch (privacyErr: any) {
      return res.status(400).json({ success: false, error: privacyErr?.message || 'Invalid commitment input.' });
    }

    const sourceTable = actionType === 'order_receipt' ? 'orders' : 'products';
    const { data: sourceRow, error: sourceErr } = await ctx.supabaseAdmin
      .from(sourceTable)
      .select('id')
      .eq('id', recordId)
      .maybeSingle();
    if (sourceErr) {
      return res.status(503).json({ success: false, code: String(sourceErr.code || 'DATABASE_READ_FAILED'), error: `Could not verify the referenced ${sourceTable} record: ${sourceErr.message}` });
    }
    if (!sourceRow?.id) {
      return res.status(404).json({
        success: false,
        error: `Referenced ${sourceTable === 'orders' ? 'order' : 'product'} record was not found in Supabase.`
      });
    }

    // Never use a browser-supplied key inside a PostgREST filter expression.
    const idempotencyKey = buildCardanoDeterministicIdempotencyKey({ network, actionType, recordId });

    const { data: existingByKey, error: existingErr } = await ctx.supabaseAdmin
      .from('cardano_testnet_receipts')
      .select('*')
      .eq('network', network)
      .eq('action_type', actionType)
      .eq('record_id', recordId)
      .limit(1)
      .maybeSingle();

    if (existingErr && isMissingTableError(existingErr)) {
      return res.status(503).json({
        success: false,
        code: 'MIGRATION_REQUIRED',
        error: 'Apply supabase/migrations/20261128000000_blockchain_testnet_receipts_and_proofs.sql in Supabase SQL Editor first.'
      });
    }
    if (existingErr) {
      return res.status(503).json({ success: false, code: String(existingErr.code || 'DATABASE_READ_FAILED'), error: `Could not read Cardano receipt state: ${existingErr.message}` });
    }

    if (existingByKey && existingByKey.status === 'confirmed') {
      return res.json({
        success: true,
        idempotentReplay: true,
        receipt: existingByKey
      });
    }

    const resolvedTxHash = submittedTxHash || existingByKey?.tx_hash || null;

    if (resolvedTxHash && !isValidCardanoTxHash(resolvedTxHash)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid Cardano transaction hash. Provide a 64-character hex txHash from Cardano Preprod/Preview.'
      });
    }

    let finalStatus: CardanoReceiptStatus = 'not_started';
    let confirmations = 0;
    let blockHeight: number | null = null;
    let blockHash: string | null = null;
    let slotNo: number | null = null;
    let explorerUrl: string | null = resolvedTxHash ? getCardanoExplorerTxUrl(network, resolvedTxHash) : null;
    let errorMessage: string | null = null;
    let verifiedAt: string | null = null;

    if (resolvedTxHash) {
      if (!cardanoCfg.status.verifySupported) {
        return res.status(503).json({
          success: false,
          code: 'PROVIDER_NOT_CONFIGURED',
          error: `Cardano testnet verification provider is not configured. Missing: ${cardanoCfg.status.missingConfig.join(', ')}`
        });
      }

      try {
        const verification = await verifyCardanoTestnetTransaction({
          txHash: resolvedTxHash,
          expectedCommitmentHash: commitmentHash
        });
        finalStatus = verification.status;
        confirmations = verification.confirmations;
        blockHeight = verification.blockHeight;
        blockHash = verification.blockHash;
        slotNo = verification.slotNo;
        explorerUrl = verification.explorerUrl;
        errorMessage = verification.errorMessage;
        if (verification.status === 'confirmed') {
          verifiedAt = new Date().toISOString();
        }
      } catch (verifyErr: any) {
        finalStatus = 'pending';
        errorMessage = verifyErr?.message || 'Testnet verification query could not complete yet.';
      }
    }

    const now = new Date().toISOString();
    const rowPayload = {
      idempotency_key: existingByKey?.idempotency_key || idempotencyKey,
      network,
      action_type: actionType,
      record_id: recordId,
      commitment_hash: commitmentHash,
      metadata_label: 674,
      tx_hash: resolvedTxHash,
      status: finalStatus,
      confirmations,
      required_confirmations: cardanoCfg.status.requiredConfirmations,
      block_height: blockHeight,
      block_hash: blockHash,
      slot_no: slotNo,
      explorer_url: explorerUrl,
      provider_name: cardanoCfg.status.provider,
      error_message: errorMessage,
      created_by: ctx.userId,
      verified_at: verifiedAt,
      updated_at: now
    };

    const mutation = existingByKey
      ? await ctx.supabaseAdmin
          .from('cardano_testnet_receipts')
          .update(rowPayload)
          .eq('id', existingByKey.id)
          .select('*')
          .single()
      : await ctx.supabaseAdmin
          .from('cardano_testnet_receipts')
          .insert({ ...rowPayload, created_at: now })
          .select('*')
          .single();

    if (mutation.error) {
      return res.status(500).json({ success: false, error: mutation.error.message || 'Failed saving Cardano receipt.' });
    }

    return res.json({
      success: true,
      idempotentReplay: Boolean(existingByKey),
      receipt: mutation.data
    });
  });

  app.post('/api/blockchain/cardano/receipts/:id/verify', async (req: Request, res: Response) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;

    const cardanoCfg = getCardanoConfigStatus();
    if (!cardanoCfg.status.enabled || !cardanoCfg.status.verifySupported) {
      return res.status(503).json({
        success: false,
        error: `Cardano testnet verification is disabled or missing config (${cardanoCfg.status.missingConfig.join(', ')}).`
      });
    }

    const receiptId = String(req.params.id || '').trim();
    const { data: existing, error: fetchErr } = await ctx.supabaseAdmin
      .from('cardano_testnet_receipts')
      .select('*')
      .eq('id', receiptId)
      .maybeSingle();

    if (fetchErr || !existing) {
      return res.status(404).json({ success: false, error: 'Cardano testnet receipt not found.' });
    }
    if (existing.status === 'confirmed') {
      return res.json({ success: true, idempotentReplay: true, receipt: existing });
    }

    const overrideTxHash = req.body?.txHash ? String(req.body.txHash).trim().toLowerCase() : existing.tx_hash;
    if (!overrideTxHash || !isValidCardanoTxHash(overrideTxHash)) {
      return res.status(400).json({
        success: false,
        error: 'A valid 64-character Cardano testnet txHash is required before verification can run.'
      });
    }

    try {
      const verification = await verifyCardanoTestnetTransaction({
        txHash: overrideTxHash,
        expectedCommitmentHash: existing.commitment_hash
      });
      const now = new Date().toISOString();
      const { data: updated, error: updErr } = await ctx.supabaseAdmin
        .from('cardano_testnet_receipts')
        .update({
          tx_hash: overrideTxHash,
          status: verification.status,
          confirmations: verification.confirmations,
          required_confirmations: verification.requiredConfirmations,
          block_height: verification.blockHeight,
          block_hash: verification.blockHash,
          slot_no: verification.slotNo,
          explorer_url: verification.explorerUrl,
          provider_name: verification.providerName,
          error_message: verification.errorMessage,
          verified_at: verification.status === 'confirmed' ? now : null,
          updated_at: now
        })
        .eq('id', existing.id)
        .select('*')
        .single();

      if (updErr) {
        return res.status(500).json({ success: false, error: updErr.message || 'Failed updating receipt status.' });
      }
      return res.json({
        success: true,
        commitmentMatchedOnChain: verification.commitmentMatchedOnChain,
        receipt: updated
      });
    } catch (err: any) {
      return res.status(502).json({ success: false, error: err?.message || 'Cardano testnet verification failed.' });
    }
  });

  // =========================================================================
  // MIDNIGHT TESTNET ROUTES (COMPLETELY SEPARATE FROM CARDANO)
  // =========================================================================

  app.get('/api/blockchain/midnight/targets', async (req: Request, res: Response) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;

    try {
      const [storesRes, providersRes] = await Promise.all([
        ctx.supabaseAdmin
          .from('stores')
          .select('id, name, city, status, created_at')
          .eq('status', 'approved')
          .order('created_at', { ascending: false })
          .limit(20),
        ctx.supabaseAdmin
          .from('service_providers')
          .select('id, business_name, provider_type, is_approved, approval_status, created_at')
          .eq('is_approved', true)
          .order('created_at', { ascending: false })
          .limit(20)
      ]);

      const storeRows = !storesRes.error && Array.isArray(storesRes.data) ? storesRes.data : [];
      const provRows = !providersRes.error && Array.isArray(providersRes.data) ? providersRes.data : [];

      const stores = storeRows.map((s: any) => {
        const commitment = computeMidnightNonPiiCommitment({
          subjectType: 'store',
          subjectId: String(s.id),
          predicateName: 'approved_store_ownership',
          isApproved: s.status === 'approved',
          categorySlug: 'retail_store'
        });
        return {
          subjectType: 'store' as MidnightSubjectType,
          subjectId: String(s.id),
          predicateName: 'approved_store_ownership' as MidnightPredicateName,
          displayLabel: s.name || `Store ${String(s.id).slice(0, 8)}`,
          categorySlug: 'retail_store',
          isApproved: s.status === 'approved',
          commitmentHash: commitment.commitmentHash,
          nullifierHash: commitment.nullifierHash
        };
      });

      const providers = provRows.map((p: any) => {
        const cat = String(p.provider_type || 'service_provider');
        const commitment = computeMidnightNonPiiCommitment({
          subjectType: 'service_provider',
          subjectId: String(p.id),
          predicateName: 'approved_partner_eligibility',
          isApproved: Boolean(p.is_approved || p.approval_status === 'approved'),
          categorySlug: cat
        });
        return {
          subjectType: 'service_provider' as MidnightSubjectType,
          subjectId: String(p.id),
          predicateName: 'approved_partner_eligibility' as MidnightPredicateName,
          displayLabel: p.business_name || `Provider ${String(p.id).slice(0, 8)}`,
          categorySlug: cat,
          isApproved: Boolean(p.is_approved || p.approval_status === 'approved'),
          commitmentHash: commitment.commitmentHash,
          nullifierHash: commitment.nullifierHash
        };
      });

      return res.json({ success: true, stores, providers });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed loading Midnight targets.' });
    }
  });

  app.get('/api/blockchain/midnight/proofs', async (req: Request, res: Response) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;

    const { data, error } = await ctx.supabaseAdmin
      .from('midnight_testnet_proofs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      if (isMissingTableError(error)) {
        return res.json({
          success: true,
          tablesReady: false,
          migrationRequired: 'supabase/migrations/20261128000000_blockchain_testnet_receipts_and_proofs.sql',
          proofs: []
        });
      }
      return res.status(500).json({ success: false, error: error.message || 'Failed loading Midnight proofs.' });
    }

    return res.json({ success: true, tablesReady: true, proofs: data || [] });
  });

  app.post('/api/blockchain/midnight/proofs', async (req: Request, res: Response) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;

    try {
      assertNoPiiInMidnightPayload((req.body || {}) as Record<string, any>);
    } catch (privacyErr: any) {
      return res.status(400).json({
        success: false,
        code: 'PRIVACY_GUARD_REJECTED',
        error: privacyErr?.message || 'Midnight privacy guard blocked forbidden PII in request payload.'
      });
    }

    const midnightCfg = getMidnightConfigStatus();
    if (!midnightCfg.status.enabled) {
      return res.status(503).json({
        success: false,
        code: 'FEATURE_DISABLED',
        error: 'Midnight testnet feature flag (FEATURE_MIDNIGHT_TESTNET) is disabled.',
        midnight: midnightCfg.status
      });
    }
    if (!midnightCfg.status.ready || midnightCfg.status.configError || midnightCfg.status.network === 'invalid') {
      return res.status(503).json({
        success: false,
        code: 'MIDNIGHT_NOT_CONFIGURED',
        error:
          midnightCfg.status.configError ||
          `Midnight testnet health/indexer verification is disabled until required endpoints are configured: ${midnightCfg.status.missingConfig.join(', ')}.`,
        midnight: midnightCfg.status
      });
    }

    const network = midnightCfg.status.network;
    const subjectTypeRaw = String(req.body?.subjectType || '').trim();
    const subjectId = String(req.body?.subjectId || '').trim();
    const predicateRaw = String(req.body?.predicateName || '').trim();
    const txHash = req.body?.txHash ? String(req.body.txHash).trim().toLowerCase() : null;
    const proofReference = req.body?.proofReference ? String(req.body.proofReference).trim() : null;

    if (subjectTypeRaw !== 'store' && subjectTypeRaw !== 'service_provider') {
      return res.status(400).json({ success: false, error: 'subjectType must be "store" or "service_provider".' });
    }
    if (predicateRaw !== 'approved_partner_eligibility' && predicateRaw !== 'approved_store_ownership') {
      return res.status(400).json({ success: false, error: 'Invalid predicateName.' });
    }
    if (!subjectId || subjectId.length > 120) {
      return res.status(400).json({ success: false, error: 'A valid opaque subjectId is required.' });
    }

    const subjectType: MidnightSubjectType = subjectTypeRaw;
    const predicateName: MidnightPredicateName = predicateRaw;

    let isApproved = false;
    let categorySlug = 'retail_store';
    if (subjectType === 'store') {
      const { data: storeRow, error: storeError } = await ctx.supabaseAdmin
        .from('stores')
        .select('id, status')
        .eq('id', subjectId)
        .maybeSingle();
      if (storeError) {
        return res.status(503).json({ success: false, code: String(storeError.code || 'DATABASE_READ_FAILED'), error: `Could not verify store eligibility: ${storeError.message}` });
      }
      if (!storeRow) {
        return res.status(404).json({ success: false, error: 'Store record not found in Supabase.' });
      }
      isApproved = storeRow.status === 'approved';
    } else {
      const { data: provRow, error: providerError } = await ctx.supabaseAdmin
        .from('service_providers')
        .select('id, provider_type, is_approved, approval_status')
        .eq('id', subjectId)
        .maybeSingle();
      if (providerError) {
        return res.status(503).json({ success: false, code: String(providerError.code || 'DATABASE_READ_FAILED'), error: `Could not verify provider eligibility: ${providerError.message}` });
      }
      if (!provRow) {
        return res.status(404).json({ success: false, error: 'Service provider record not found in Supabase.' });
      }
      isApproved = Boolean(provRow.is_approved || provRow.approval_status === 'approved');
      categorySlug = String(provRow.provider_type || 'service_provider');
    }

    if (!isApproved) {
      return res.status(400).json({
        success: false,
        error: 'Midnight eligibility proof cannot be issued because the partner is not approved in Findora Master Admin governance.'
      });
    }

    let commitmentHash = '';
    let nullifierHash = '';
    try {
      const computed = computeMidnightNonPiiCommitment({
        subjectType,
        subjectId,
        predicateName,
        isApproved,
        categorySlug
      });
      commitmentHash = computed.commitmentHash;
      nullifierHash = computed.nullifierHash;
    } catch (privacyErr: any) {
      return res.status(400).json({ success: false, error: privacyErr?.message || 'Midnight witness blocked by privacy guard.' });
    }

    // Stable server-computed key; never interpolate untrusted input into .or().
    const idempotencyKey = buildMidnightDeterministicIdempotencyKey({ network, subjectType, subjectId, predicateName });

    const { data: existingByKey, error: existingErr } = await ctx.supabaseAdmin
      .from('midnight_testnet_proofs')
      .select('*')
      .eq('network', network)
      .eq('subject_type', subjectType)
      .eq('subject_id', subjectId)
      .eq('predicate_name', predicateName)
      .limit(1)
      .maybeSingle();

    if (existingErr && isMissingTableError(existingErr)) {
      return res.status(503).json({
        success: false,
        code: 'MIGRATION_REQUIRED',
        error: 'Apply supabase/migrations/20261128000000_blockchain_testnet_receipts_and_proofs.sql in Supabase SQL Editor first.'
      });
    }
    if (existingErr) {
      return res.status(503).json({ success: false, code: String(existingErr.code || 'DATABASE_READ_FAILED'), error: `Could not read Midnight proof state: ${existingErr.message}` });
    }

    if (existingByKey && existingByKey.status === 'confirmed') {
      return res.json({ success: true, idempotentReplay: true, proof: existingByKey });
    }

    const verification = await checkMidnightTestnetHealthAndVerify({
      commitmentHash,
      nullifierHash,
      subjectType,
      predicateName,
      txHash: txHash || existingByKey?.tx_hash || null,
      proofReference: proofReference || existingByKey?.proof_reference || null
    });

    const now = new Date().toISOString();
    const payload = {
      idempotency_key: existingByKey?.idempotency_key || idempotencyKey,
      network,
      subject_type: subjectType,
      subject_id: subjectId,
      predicate_name: predicateName,
      commitment_hash: commitmentHash,
      nullifier_hash: nullifierHash,
      proof_reference: verification.proofReference,
      tx_hash: verification.txHash,
      contract_address: verification.contractAddress,
      status: verification.status,
      verifier_endpoint: verification.verifierEndpoint,
      error_message: verification.errorMessage,
      created_by: ctx.userId,
      verified_at: verification.status === 'confirmed' ? now : null,
      updated_at: now
    };

    const mutation = existingByKey
      ? await ctx.supabaseAdmin
          .from('midnight_testnet_proofs')
          .update(payload)
          .eq('id', existingByKey.id)
          .select('*')
          .single()
      : await ctx.supabaseAdmin
          .from('midnight_testnet_proofs')
          .insert({ ...payload, created_at: now })
          .select('*')
          .single();

    if (mutation.error) {
      return res.status(500).json({ success: false, error: mutation.error.message || 'Failed saving Midnight proof record.' });
    }

    return res.json({
      success: true,
      idempotentReplay: Boolean(existingByKey),
      proof: mutation.data
    });
  });

  app.post('/api/blockchain/midnight/proofs/:id/verify', async (req: Request, res: Response) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;

    const midnightCfg = getMidnightConfigStatus();
    if (!midnightCfg.status.enabled || !midnightCfg.status.ready) {
      return res.status(503).json({
        success: false,
        error: `Midnight testnet verification is disabled or missing config (${midnightCfg.status.missingConfig.join(', ')}).`
      });
    }

    const proofId = String(req.params.id || '').trim();
    const { data: existing, error: fetchErr } = await ctx.supabaseAdmin
      .from('midnight_testnet_proofs')
      .select('*')
      .eq('id', proofId)
      .maybeSingle();

    if (fetchErr || !existing) {
      return res.status(404).json({ success: false, error: 'Midnight testnet proof not found.' });
    }
    if (existing.status === 'confirmed') {
      return res.json({ success: true, idempotentReplay: true, proof: existing });
    }

    const txHash = req.body?.txHash ? String(req.body.txHash).trim().toLowerCase() : existing.tx_hash;
    const verification = await checkMidnightTestnetHealthAndVerify({
      commitmentHash: existing.commitment_hash,
      nullifierHash: existing.nullifier_hash,
      subjectType: existing.subject_type,
      predicateName: existing.predicate_name,
      txHash,
      proofReference: req.body?.proofReference || existing.proof_reference
    });

    const now = new Date().toISOString();
    const { data: updated, error: updErr } = await ctx.supabaseAdmin
      .from('midnight_testnet_proofs')
      .update({
        tx_hash: verification.txHash,
        proof_reference: verification.proofReference,
        contract_address: verification.contractAddress,
        status: verification.status,
        verifier_endpoint: verification.verifierEndpoint,
        error_message: verification.errorMessage,
        verified_at: verification.status === 'confirmed' ? now : null,
        updated_at: now
      })
      .eq('id', existing.id)
      .select('*')
      .single();

    if (updErr) {
      return res.status(500).json({ success: false, error: updErr.message || 'Failed updating Midnight proof.' });
    }

    return res.json({ success: true, proof: updated });
  });
};
