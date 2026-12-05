import type { Owner } from './signing-session';
import type { OtpChannel } from './transaction';

export type EnvelopeStatus = 'CREATED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED';
export type SigningMode = 'PARALLEL' | 'SEQUENTIAL';

export interface CreateEnvelopeRequest {
  signingMode: SigningMode;
  totalSigners: number;
  document: { content: string; filename?: string };
  metadata?: Record<string, string>;
  locale?: 'pt-BR' | 'en' | 'es';
  returnUrl?: string;
  cancelUrl?: string;
  expiresInMinutes?: number;
  /**
   * When provided, SignDocs automatically sends an invite email to each
   * signer as they are added to the envelope (if their email differs
   * from the owner's), and notifies the owner on every signer completion
   * plus a final "all signed" message. See {@link Owner}.
   */
  owner?: Owner;
  /**
   * Signer confidentiality: when `true`, no signer sees the identity, e-mail,
   * CPF/CNPJ, count or position of the others, during or after the flow. The
   * envelope creator still sees everything through the authenticated
   * endpoints. Requires the tenant to be enabled by SignDocs; otherwise `true`
   * returns 403 `SIGNER_CONFIDENTIALITY_NOT_ENABLED`. On an enabled tenant,
   * omitting the field means `true`: send `false` to turn it off for this
   * envelope.
   */
  signerConfidentiality?: boolean;
}

export interface Envelope {
  envelopeId: string;
  status: EnvelopeStatus;
  signingMode: SigningMode;
  totalSigners: number;
  documentHash: string;
  createdAt: string;
  expiresAt: string;
  /**
   * Effective signer-confidentiality value, resolved with the tenant default.
   * Optional only for compatibility with servers that predate the field.
   */
  signerConfidentiality?: boolean;
}

export interface AddEnvelopeSessionRequest {
  signer: {
    name: string;
    userExternalId: string;
    cpf?: string;
    cnpj?: string;
    email?: string;
    phone?: string;
    birthDate?: string;
    otpChannel?: OtpChannel;
  };
  policy: { profile: string };
  purpose?: 'DOCUMENT_SIGNATURE' | 'ACTION_AUTHENTICATION';
  signerIndex: number;
  returnUrl?: string;
  cancelUrl?: string;
  metadata?: Record<string, string>;
  /**
   * Channels SignDocs uses to deliver the signing link to this signer; each
   * signer picks their own. Omit to keep the previous behavior: the invite
   * email only. In a SEQUENTIAL envelope a later signer receives the link
   * over these channels when their turn comes. Same rules as `deliverVia` on
   * `CreateSigningSessionRequest`.
   */
  deliverVia?: Array<'email' | 'whatsapp' | 'telegram'>;
}

export interface EnvelopeSession {
  sessionId: string;
  transactionId: string;
  signerIndex: number;
  status: string;
  url: string;
  clientSecret: string;
  expiresAt: string;
  /**
   * Set to `true` when the server dispatched an invitation email to
   * `signer.email` at the time this session was added. Populated only
   * when the envelope was created with an `owner` and the signer's
   * email differs from the owner's.
   */
  inviteSent?: boolean;
  /**
   * `true` when Meta accepted the WhatsApp message carrying the link —
   * accepted, not delivered. Omitted otherwise.
   */
  whatsappInviteSent?: boolean;
  /**
   * Result of the Telegram delivery, present whenever `deliverVia` included
   * `telegram`. `false` means the link did not reach the signer over
   * Telegram (no CPF registered with the bot, or the send failed).
   */
  telegramInviteSent?: boolean;
}

export interface EnvelopeSessionSummary {
  sessionId: string;
  transactionId: string;
  signerIndex: number;
  signerName: string;
  status: string;
  completedAt?: string;
  evidenceId?: string;
}

export interface EnvelopeDetail {
  envelopeId: string;
  status: EnvelopeStatus;
  signingMode: SigningMode;
  totalSigners: number;
  addedSessions: number;
  completedSessions: number;
  documentHash: string;
  sessions: EnvelopeSessionSummary[];
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  combinedSignedPdfUrl?: string;
  /**
   * Whether the envelope uses signer confidentiality. Does not affect this
   * response: the creator always sees every signer.
   */
  signerConfidentiality?: boolean;
}

export interface EnvelopeCombinedStampResponse {
  envelopeId: string;
  downloadUrl: string;
  expiresIn: number;
  signerCount: number;
}

/**
 * Result of cancelling an entire envelope.
 *
 * `preservedSignedCount` reports signatures already collected, which are left
 * untouched — cancelling stops the pending signers, it never invalidates
 * evidence already gathered. `alreadyCancelled` is set when the envelope was
 * already CANCELLED, in which case `cancelledCount` is 0; the endpoint is
 * idempotent, so re-cancelling is a safe no-op.
 */
export interface CancelEnvelopeResponse {
  envelopeId: string;
  status: string;
  cancelledCount: number;
  preservedSignedCount: number;
  cancelledSessions: { sessionId: string; transactionId: string }[];
  alreadyCancelled?: boolean;
}
