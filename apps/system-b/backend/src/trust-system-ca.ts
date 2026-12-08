import tls from 'node:tls';

/**
 * Also trust the operating system's certificate store, not just Node's bundled
 * one. Antivirus web shields (Avast, Kaspersky) and corporate proxies re-sign
 * HTTPS traffic with their own root, which Windows trusts but Node does not:
 * without this, every Supabase, Brevo and holiday call fails with
 * UNABLE_TO_VERIFY_LEAF_SIGNATURE. Needs Node 22.19+; older versions skip it.
 */
export function trustSystemCertificates(): void {
  const { getCACertificates, setDefaultCACertificates } = tls as typeof tls & {
    getCACertificates?: (type: 'default' | 'system') => string[];
    setDefaultCACertificates?: (certs: string[]) => void;
  };
  if (!getCACertificates || !setDefaultCACertificates) return;
  try {
    setDefaultCACertificates([
      ...new Set([...getCACertificates('default'), ...getCACertificates('system')]),
    ]);
  } catch {
    // Keep Node's bundled certificates if the system store can't be read.
  }
}

trustSystemCertificates();
