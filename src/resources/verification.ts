import { HttpClient } from '../http-client';
import {
  VerificationResponse,
  VerificationDownloadsResponse,
  EnvelopeVerificationResponse,
  VerifyDocumentRequest,
  VerifyDocumentResponse,
} from '../types/evidence';

export class VerificationResource {
  constructor(private readonly http: HttpClient) {}

  async verify(evidenceId: string, options?: { timeout?: number }): Promise<VerificationResponse> {
    return this.http.request<VerificationResponse>({
      method: 'GET',
      path: `/v1/verify/${evidenceId}`,
      noAuth: true,
      timeout: options?.timeout,
    });
  }

  async downloads(evidenceId: string, options?: { timeout?: number }): Promise<VerificationDownloadsResponse> {
    return this.http.request<VerificationDownloadsResponse>({
      method: 'GET',
      path: `/v1/verify/${evidenceId}/downloads`,
      noAuth: true,
      timeout: options?.timeout,
    });
  }

  /**
   * Verify a multi-signer envelope by its ID.
   *
   * Returns the envelope status, signers list (each with an `evidenceId`
   * for drill-down), and consolidated download URLs. For non-PDF envelopes
   * signed with digital certificates, the consolidated `.p7s` containing
   * every signer's `SignerInfo` is exposed via
   * `downloads.consolidatedSignature`.
   *
   * Public endpoint — no authentication required.
   */
  async verifyEnvelope(envelopeId: string, options?: { timeout?: number }): Promise<EnvelopeVerificationResponse> {
    return this.http.request<EnvelopeVerificationResponse>({
      method: 'GET',
      path: `/v1/verify/envelope/${envelopeId}`,
      noAuth: true,
      timeout: options?.timeout,
    });
  }

  /**
   * Inspect an uploaded PDF for embedded electronic/digital signatures.
   *
   * Unlike the other `verify*` methods on this resource, this is an
   * **authenticated** endpoint: it sends a Bearer JWT and requires the
   * `verification:write` scope. It is also **production-credentials only**
   * — the signature-detection backend is not provisioned in HML, so calls
   * made with sandbox credentials will fail at runtime.
   *
   * Idempotent, and metered: each distinct call consumes one unit of the
   * `verification` quota. Retrying under one key returns the original answer
   * without charging again — which is always the correct answer, since the
   * result is a pure function of the PDF.
   *
   * With `validate: true`, each signature is also validated against
   * ICP-Brasil (integrity, chain to an ICP-Brasil root, certificate validity
   * at signing time, CRL revocation unless `checkRevocation: false`). That
   * option is contracted separately (`403` without it) and consumes the
   * `signatureValidations` quota instead of `verification`. A certificate
   * that expired *after* signing still yields `VALID`; only proven
   * revocation, tampering or a non-ICP chain yield `INVALID`, and an
   * unreachable CRL yields `INDETERMINATE`. The response never contains the
   * signer's identity.
   *
   * @param request The base64-encoded PDF (`content`), optional `filename`,
   *   and the optional `validate` / `checkRevocation` flags.
   */
  async verifyDocument(
    request: VerifyDocumentRequest,
    idempotencyKey?: string,
    options?: { timeout?: number },
  ): Promise<VerifyDocumentResponse> {
    return this.http.requestWithIdempotency<VerifyDocumentResponse>(
      {
        method: 'POST',
        path: '/v1/verify/document',
        body: request,
        timeout: options?.timeout,
      },
      idempotencyKey,
    );
  }
}
