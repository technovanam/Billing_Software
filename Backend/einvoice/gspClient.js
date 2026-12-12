// E-invoice (IRN) generation through a GST Suvidha Provider.
//
// Two kinds of credentials:
// - the platform's GSP account (EINVOICE_GSP, EINVOICE_BASE_URL,
//   EINVOICE_CLIENT_ID, EINVOICE_CLIENT_SECRET in .env), shared by all businesses;
// - each business's own e-invoice API user on the IRP (gstin, username,
//   password), saved by that business and passed in as `taxpayer`.
// A business can therefore only create IRNs for its own GSTIN.
//
// Adapter contract: generateIrn(payload, env, taxpayer, fetchImpl)
//   -> { irn, ackNo, ackDate, signedInvoice, signedQrCode, ewbNo? }

const REQUIRED = ['EINVOICE_GSP', 'EINVOICE_BASE_URL', 'EINVOICE_CLIENT_ID', 'EINVOICE_CLIENT_SECRET'];

class GspNotConfiguredError extends Error {
  constructor(missing) {
    super('E-invoice GSP is not configured');
    this.missing = missing;
  }
}

class GspError extends Error {
  constructor(message, details) {
    super(message);
    this.details = details;
  }
}

function config(env = process.env) {
  const missing = REQUIRED.filter((k) => !env[k]);
  return { missing, configured: missing.length === 0, provider: env.EINVOICE_GSP || '' };
}

// Generic adapter for GSPs that expose the NIC IRP API as-is behind their own
// base URL (the common "pass-through" style): an auth call that returns an
// AuthToken, then POST /eicore/v1.03/Invoice with NIC headers. Providers that
// differ get their own adapter below.
const passThroughNic = {
  async authenticate(env, taxpayer, fetchImpl) {
    const res = await fetchImpl(`${env.EINVOICE_BASE_URL}/eivital/v1.04/auth`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        client_id: env.EINVOICE_CLIENT_ID,
        client_secret: env.EINVOICE_CLIENT_SECRET,
        gstin: taxpayer.gstin,
      },
      body: JSON.stringify({ UserName: taxpayer.username, Password: taxpayer.password, ForceRefreshAccessToken: false }),
    });
    const body = await res.json().catch(() => ({}));
    const token = body?.Data?.AuthToken || body?.data?.AuthToken;
    if (!res.ok || !token) throw new GspError('GSP login failed', body);
    return token;
  },
  async generateIrn(payload, env, taxpayer, fetchImpl) {
    const token = await this.authenticate(env, taxpayer, fetchImpl);
    const res = await fetchImpl(`${env.EINVOICE_BASE_URL}/eicore/v1.03/Invoice`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        client_id: env.EINVOICE_CLIENT_ID,
        client_secret: env.EINVOICE_CLIENT_SECRET,
        gstin: taxpayer.gstin,
        user_name: taxpayer.username,
        AuthToken: token,
      },
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => ({}));
    const data = body?.Data || body?.data;
    if (!res.ok || !data?.Irn) {
      const msg = body?.ErrorDetails?.map?.((e) => `${e.ErrorCode}: ${e.ErrorMessage}`).join('; ') || body?.message || 'IRN generation failed';
      throw new GspError(msg, body);
    }
    return {
      irn: data.Irn,
      ackNo: String(data.AckNo || ''),
      ackDate: data.AckDt || '',
      signedInvoice: data.SignedInvoice || '',
      signedQrCode: data.SignedQRCode || '',
      ewbNo: data.EwbNo || null,
    };
  },
};

const ADAPTERS = {
  'nic-passthrough': passThroughNic,
};

const GSTIN_RE = /^\d{2}[A-Z0-9]{13}$/;

// taxpayer: { gstin, username, password } of the business making the request.
async function generateIrn(payload, { env = process.env, fetchImpl = globalThis.fetch, taxpayer } = {}) {
  const cfg = config(env);
  if (!cfg.configured) throw new GspNotConfiguredError(cfg.missing);
  const adapter = ADAPTERS[cfg.provider];
  if (!adapter) throw new GspNotConfiguredError([`EINVOICE_GSP must be one of: ${Object.keys(ADAPTERS).join(', ')}`]);
  if (!taxpayer || !GSTIN_RE.test(String(taxpayer.gstin || '')) || !taxpayer.username || !taxpayer.password) {
    throw new GspError('Save your e-invoice API username and password in Settings first.');
  }
  // The invoice must be issued by the business whose credentials are used.
  const seller = String(payload?.SellerDtls?.Gstin || '').toUpperCase();
  if (seller !== taxpayer.gstin) {
    throw new GspError(`The invoice seller GSTIN (${seller || 'missing'}) does not match your business GSTIN (${taxpayer.gstin}).`);
  }
  return adapter.generateIrn(payload, env, taxpayer, fetchImpl);
}

module.exports = { generateIrn, config, GspNotConfiguredError, GspError, ADAPTERS, GSTIN_RE };
