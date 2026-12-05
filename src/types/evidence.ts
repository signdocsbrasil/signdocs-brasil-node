import type { SignatureTimestamp } from './signing';
import { Policy, StepResult } from './transaction';

export interface Evidence {
  tenantId: string;
  transactionId: string;
  evidenceId: string;
  status: string;
  signer: {
    name: string;
    cpf?: string;
    cnpj?: string;
    userExternalId: string;
  };
  steps: EvidenceStep[];
  document?: {
    hash: string;
    filename: string;
  };
  createdAt: string;
  completedAt?: string;
}

export interface EvidenceStep {
  type: string;
  status: string;
  completedAt?: string;
  result?: Record<string, unknown>;
}

export interface VerificationResponse {
  evidenceId: string;
  status: string;
  transactionId: string;
  /** Present only when the evidence belongs to a multi-signer envelope. */
  envelopeId?: string;
  completedAt?: string;
  purpose: string;
  documentHash: string;
  evidenceHash: string;
  policy: Policy;
  steps: Array<{
    type: string;
    status: string;
    order: number;
    completedAt?: string;
    /** ICP-Brasil timestamp on a DIGITAL_SIGN_A1 step, when the tenant has the feature. */
    signatureTimestamp?: Pick<SignatureTimestamp, 'genTime' | 'tsaName' | 'policyOid'>;
  }>;
  signer: {
    displayName?: string;
    cpfCnpj?: string;
  };
  tenantName: string;
  tenantCnpj?: string;
  createdAt: string;
}

export interface VerificationDownloadArtifact {
  url: string;
  filename: string;
}

export interface VerificationDownloadsResponse {
  evidenceId: string;
  downloads: {
    originalDocument: VerificationDownloadArtifact | null;
    evidencePack: VerificationDownloadArtifact | null;
    finalPdf: VerificationDownloadArtifact | null;
    /**
     * PKCS#7 / CMS detached `.p7s` for digital-cert signing of non-PDF
     * documents. Present only for **standalone signing sessions**
     * (single-signer). For evidences belonging to a multi-signer envelope
     * this field is omitted entirely; the consolidated `.p7s` for the
     * envelope is exposed via {@link EnvelopeVerificationResponse}.
     */
    signedSignature?: VerificationDownloadArtifact | null;
  };
  /**
   * `true` when the evidence belongs to an envelope with signer
   * confidentiality. `downloads.finalPdf` is then always `null`: the signed
   * PDF goes only to the envelope creator.
   */
  signerConfidentiality?: boolean;
}

/**
 * Cryptographic signature type detected in a PDF by
 * `POST /v1/verify/document`.
 *
 * - `pades` — PAdES (PDF Advanced Electronic Signatures).
 * - `pkcs7` — PKCS#7 / CMS detached signature.
 * - `legacy` — older / non-standard signature embedding.
 * - `digital_certificate` — ICP-Brasil digital-certificate signature.
 */
export type SignatureType = 'pades' | 'pkcs7' | 'legacy' | 'digital_certificate';

/** Outcome of an ICP-Brasil validation (per signature or per document). */
export type ValidationStatus = 'VALID' | 'INVALID' | 'INDETERMINATE';

/**
 * ICP-Brasil validation of one signature, returned only when the request set
 * `validate: true`. Never contains the signer's identity.
 *
 * Enum-like fields are typed with their known values but kept open
 * (`| string`) so a value added server-side does not break callers.
 */
export interface SignatureValidation {
  status: ValidationStatus | (string & {});
  /**
   * Why the signature is `INVALID` (e.g. `DIGEST_MISMATCH`, `NOT_ICP_BRASIL`,
   * `CERTIFICATE_REVOKED`) or `INDETERMINATE` (e.g. `CHAIN_INCOMPLETE`,
   * `REVOCATION_UNKNOWN`). Empty when `VALID`.
   */
  reasons: string[];
  /** The signature value matches and the signed bytes were not altered. */
  integrity: 'VALID' | 'INVALID' | 'UNKNOWN' | (string & {});
  certificateChain: 'ICP_BRASIL' | 'NOT_ICP_BRASIL' | 'INCOMPLETE' | 'UNKNOWN' | (string & {});
  /** `null` when validation stopped before this check. */
  certificateValidAtSigningTime: boolean | null;
  revocation: 'GOOD' | 'REVOKED' | 'UNKNOWN' | 'NOT_CHECKED' | (string & {});
  /** ISO 8601 date-time of revocation, present when `revocation` is `REVOKED`. */
  revokedAt?: string;
  /** ISO 8601 signing time claimed by the signer (not a trusted timestamp). */
  signingTime: string | null;
  /** The signature covers the whole file. */
  coversWholeDocument: boolean;
  /** An RFC 3161 timestamp token is attached (presence only; not validated). */
  hasTimestamp: boolean;
}

/** Document-level summary, returned only when the request set `validate: true`. */
export interface DocumentValidation {
  /** `VALID` requires at least one signature, all `VALID`, and nothing appended after the last one. */
  status: ValidationStatus | (string & {});
  /** Document-level reasons: `NO_SIGNATURES`, `MODIFIED_AFTER_LAST_SIGNATURE`. */
  reasons: string[];
  validSignatures: number;
  invalidSignatures: number;
  indeterminateSignatures: number;
  /** No signature covers the whole file: content was appended after the last signature. */
  modifiedAfterLastSignature: boolean;
  revocationChecked: boolean;
}

/** A single signature detected by {@link VerifyDocumentResponse}. */
export interface DetectedSignature {
  method: string;
  type: SignatureType;
  subFilter?: string;
  filter?: string;
  confidence: number;
  /** Present only when the request set `validate: true`. */
  validation?: SignatureValidation;
}

/**
 * Request body for `POST /v1/verify/document`.
 */
export interface VerifyDocumentRequest {
  /** Base64-encoded PDF to inspect. Required. */
  content: string;
  /** Optional original filename, used only for reporting. */
  filename?: string;
  /**
   * Also validate each signature against ICP-Brasil: integrity, certificate
   * chain to an ICP-Brasil root, certificate validity at signing time, and
   * revocation (CRL). Contracted separately — tenants without it get `403`.
   * Consumes the `signatureValidations` quota instead of `verification`.
   */
  validate?: boolean;
  /**
   * Check revocation via CRL (server default `true`). Only allowed together
   * with `validate: true`; set `false` for a faster answer without network access.
   */
  checkRevocation?: boolean;
}

/**
 * Response from `POST /v1/verify/document` — the result of inspecting an
 * uploaded PDF for embedded electronic/digital signatures.
 */
export interface VerifyDocumentResponse {
  signed: boolean;
  signatureCount: number;
  signatures: DetectedSignature[];
  /** Document-level validation summary; present only when the request set `validate: true`. */
  validation?: DocumentValidation;
  /** ISO 8601 date-time at which the document was inspected. */
  checkedAt: string;
}

/** Per-signer entry in {@link EnvelopeVerificationResponse}. */
export interface EnvelopeVerificationSigner {
  signerIndex: number;
  displayName: string;
  cpfCnpj?: string;
  status: string;
  policyProfile?: string;
  /** Present only for completed signers; use with `verification.verify()`. */
  evidenceId?: string;
  completedAt?: string;
}

/**
 * Response from `GET /v1/verify/envelope/{envelopeId}` — public verification
 * data for a multi-signer envelope.
 */
export interface EnvelopeVerificationResponse {
  envelopeId: string;
  status: string;
  signingMode: 'PARALLEL' | 'SEQUENTIAL';
  /**
   * `true` when the envelope uses signer confidentiality. `totalSigners`,
   * `completedSessions`, `signers` and `downloads` are then omitted.
   */
  signerConfidentiality?: boolean;
  /** Omitted when `signerConfidentiality` is `true`. */
  totalSigners?: number;
  /** Omitted when `signerConfidentiality` is `true`. */
  completedSessions?: number;
  documentHash: string;
  tenantName?: string;
  tenantCnpj?: string;
  /** Omitted when `signerConfidentiality` is `true`. */
  signers?: EnvelopeVerificationSigner[];
  downloads?: {
    /** PDF combined with all embedded signatures (PDF envelopes only). */
    combinedSignedPdf?: VerificationDownloadArtifact;
    /**
     * Consolidated PKCS#7 / CMS detached `.p7s` containing every signer's
     * `SignerInfo` (non-PDF envelopes only). Promoted on completion of the
     * final signer.
     */
    consolidatedSignature?: VerificationDownloadArtifact;
  };
  createdAt: string;
  completedAt?: string;
}
