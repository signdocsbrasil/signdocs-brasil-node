# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [3.5.0] - 2026-12-05

### Added

- Signer confidentiality on envelopes. `signerConfidentiality` (optional boolean) on the
  create-envelope request: when `true`, no signer sees the identity, count or position of the
  others; the creator still sees everything. It needs the tenant to be enabled by SignDocs
  (otherwise `true` returns 403 `SIGNER_CONFIDENTIALITY_NOT_ENABLED`), and on an enabled tenant
  omitting it means `true`, so send `false` to turn it off for one envelope. It is sent only when
  set, so existing calls produce the same request as before. The field is also read on the
  create-envelope and get-envelope responses, on public envelope verification and on evidence
  downloads (where `finalPdf` is then always null).

### Changed

- `EnvelopeVerificationResponse.totalSigners`, `completedSessions` and `signers` are now optional,
  matching the API: a confidential envelope omits them. Code that reads them under
  `strictNullChecks` needs a guard; the runtime value was already absent in that case.

## [3.4.0] - 2026-11-27

### Added

- `verification.verifyDocument()` accepts the optional `validate` and `checkRevocation` flags of
  `POST /v1/verify/document`. With `validate: true` the response carries a per-signature
  `validation` (`SignatureValidation`: status, reasons, integrity, certificate chain, validity at
  signing time, revocation, signing time) and a document-level `validation`
  (`DocumentValidation`). New exported types: `SignatureValidation`, `DocumentValidation`,
  `ValidationStatus`. ICP-Brasil validation is contracted separately (`403` without it) and
  consumes the `signatureValidations` quota. Without the flags, requests and responses are
  unchanged.

## [3.3.0] - 2026-11-04

### Added

- `signingSessions.resendInvite(sessionId, request?, idempotencyKey?, options?)` for
  `POST /v1/signing-sessions/{sessionId}/resend-invite`, with `ResendSigningInviteRequest` and
  `ResendSigningInviteResponse`. Carries an idempotency key, generated when none is passed, so
  automatic retries do not send a second message.

## [3.2.0] - 2026-10-05

### Added

- Support for the ICP-Brasil signature timestamp (carimbo do tempo). On tenants with the
  feature, the server embeds an RFC 3161 token from an accredited ACT in every digital-certificate
  signature (PAdES-B-T / CAdES-T). Nothing changes in the signing flow.
- `SignatureTimestamp` (`genTime`, `tsaName`, `serial`, `policyOid`, `tokenSha256`) and
  `signatureTimestamp?` on the complete-signing result's `digitalSignature`, on
  `StepResult.digitalSignature` and (summary) on `VerificationResponse.steps[]`.
- `signedP7sHash?` and `documentFormat?` on the complete-signing result, which the API already
  returned for generic (non-PDF) documents.
- `code?` and `retryable?` on `ProblemDetail`, and `code` on `SignDocsBrasilApiError`. A 503 with
  `code === 'TIMESTAMP_UNAVAILABLE'` from `signing.complete` means the ACT was unavailable: the
  signature request stays pending, so resend the same `rawSignatureBase64` after `Retry-After`.

## [3.1.0] - 2026-09-11

### Added

- `deliverVia` on `CreateSigningSessionRequest` and `AddEnvelopeSessionRequest`:
  the channels SignDocs uses to deliver the signing link to that signer,
  `'email'`, `'whatsapp'` and/or `'telegram'`. Omit it and nothing changes: the
  invite email only, as before. WhatsApp and Telegram are enabled per tenant on
  request; `whatsapp` requires `signer.phone` in E.164 and `telegram` requires
  `signer.cpf`. Each WhatsApp or Telegram send consumes the tenant's message
  quota; once it runs out the API responds 429.
- `whatsappInviteSent` and `telegramInviteSent` on `SigningSession` and
  `EnvelopeSession`, next to `inviteSent`. `whatsappInviteSent` is `true` only
  when Meta accepted the message (accepted, not delivered) and is omitted
  otherwise; `telegramInviteSent` is present whenever `telegram` was requested,
  `false` when the link did not reach the signer.

### Changed

- `OtpChannel` is now `'email' | 'sms' | 'whatsapp' | 'telegram'`, matching the
  API. The signer `otpChannel` on `CreateSigningSessionRequest` and
  `AddEnvelopeSessionRequest`, `AdvanceSessionRequest.otpChannel`,
  `ResendOtpRequest.channel` and `BootstrapSigner.availableOtpChannels` were
  each hard-coded to `'email' | 'sms'` and now use `OtpChannel`.
  - **Heads-up:** `availableOtpChannels` is a response field, so it can now
    carry `'whatsapp'` or `'telegram'`. An exhaustive `switch` over it (one that
    ends in a `never` check) stops compiling until it handles the two new values.

## [3.0.1] - 2026-09-07

### Changed

- The `EnrollmentSource` union gained `ORGANIZATION_PROVIDED`. `BANK_PROVIDED` is
  the former name of the same value and stays in the union: enrollments made
  before September 2026, and every evidence pack sealed before then, still carry it.
- Package description and keywords now lead in Portuguese, so the SDK is
  findable on npm for "assinatura digital" and "assinatura eletrônica"
  rather than only by name.

## [3.0.0] - 2026-09-02

### Removed

- **BREAKING — three webhook event types left the API**, and with them
  the `'STEP.STARTED'`, `'STEP.COMPLETED'` and `'STEP.FAILED'` members of
  `WebhookEventType`.
  They were published for about a year and **never emitted once**: declared in
  the enum, accepted at registration, produced by nothing. Removed rather than
  implemented — a step is an internal unit of the policy engine, and at 500
  sessions a month the three of them would have meant several deliveries per
  session to say what `SIGNING_SESSION.COMPLETED` and `TRANSACTION.FALLBACK`
  already say once.
  - **What to do:** delete them from the `events` array you register with.
    `POST /v1/webhooks` now rejects them with 400, so a subscription carrying
    one fails outright rather than silently never firing.
  - Nothing stops arriving that used to arrive. That is the whole point: no
    delivery of these ever happened, in any environment.
  - `STEP.PURPOSE_DISCLOSURE_SENT` is untouched — it is a real NT65 notification
    with a real producer.

### Added

- The three events that *were* declared without a producer and have now been
  built are emitted by the API as of the same date, and need no SDK change to
  receive: `TRANSACTION.FAILED` (terminal failure of the hosted flow),
  `QUOTA.WARNING` (monthly usage crossed 80% of plan, once per dimension per
  month) and `API.DEPRECATION_NOTICE` (a deprecated endpoint was called, once
  per endpoint per day).
- The contract is now 20 event types, every one of which has a producer in the
  API. A type in this enum that never arrives is a defect to report, not an
  expectation to calibrate.

## [2.3.0] - 2026-09-01

### Added

- **`referenceQuality`** — one field answering "is this photo good enough as a
  reference": `usable`, `marginal` or `rejected`. Present on every enrollment
  response: single, batch row, real write and dry run alike.
  - Read it instead of deriving the answer from `warnings`. Before this, a real
    enrolment had no verdict at all while a dry run of the same photo returned
    one — two shapes for one question.
  - Deliberately **not** `status`. On a batch row `status` says what happened to
    the write (`enrolled` / `failed`), which is a different question. A poor
    photo that stored fine is `status: enrolled` with
    `referenceQuality: marginal` — the combination worth acting on, and one
    field could not express it.

- **Capture metrics on every enrollment response**, not just on a dry run.
  `quality` (brightness, sharpness), `pose`, `faceCoverage` and `warnings` now
  come back from a **successful** enrolment too.
  - This closes the gap that mattered: `faceConfidence` answers *"is this a
    face?"*, and a dark, blurred photo scores **99.99** on it. Anyone enrolling
    one user at a time got that reassuring number and no other signal, while
    batch callers using `dryRun` saw the whole picture.
  - The photo is stored either way; knowing it is weak now beats finding out
    from a failed signature three months later. Costs no extra Rekognition
    call — the data was already being fetched and discarded.
- **`dryRun` on the single enrollment endpoint**, for symmetry with the batch,
  plus an `inspect` helper that sets it for you. Same verdict, from the same
  code, so a photo cannot be judged differently depending on which endpoint you
  asked.

- **Batch enrollment** — `POST /v1/users/enrollments`, up to 25 users per
  request. No SDK exposed this endpoint before; the route itself only went live
  the day prior.
  - The documented cap is 25 rows, but the binding limit is the request body
    (~6 MB, and base64 inflates each photo by a third). At 640x640 all 25 slots
    fit; at full camera resolution you get about 8.
  - **Partial success returns `200`.** One unusable photo must not reject the
    other twenty-four, so every row reports its own outcome. Read `results`, not
    the HTTP status, or a half-failed batch looks like a success.
- **`dryRun` — reference photo screening.** Inspects every row and writes
  nothing: no image reaches storage, no record is created, and the 90-day
  retention clock never starts.
  - It exists because Rekognition's confidence answers *"is this a face?"*, not
    *"is this a good reference?"* Measured: a photo at brightness 15 and
    sharpness 13 enrols successfully at 99.99 confidence, then fails face
    matching months later, one user at a time.
  - Three states, since "can I enrol this?" has three answers. **`marginal` is
    the one to act on** — it enrols without complaint today and is exactly what
    becomes a rejected signature later.
  - Rows carry `quality` (brightness, sharpness), `pose` (yaw, pitch, roll),
    `faceCoverage` and `warnings`: `LOW_BRIGHTNESS`, `LOW_SHARPNESS`,
    `FACE_TOO_SMALL`, `HEAD_TURNED`.
  - Costs the same one Rekognition call per row that enrolling costs. The
    saving is not money — it is not storing biometrics already judged unusable.

## [2.2.0] - 2026-08-31

### Added

- **Enrollment read and erase** — `GET` and `DELETE` on
  `/v1/users/{userExternalId}/enrollment`. Only `PUT` was exposed before, so
  neither the re-enrolment sweep nor LGPD art. 18 erasure was reachable from
  the SDK.
  - `GET` reports `expiresAt` / `expired`. The reference image is hard-deleted
    by lifecycle 90 days after enrolment and the record outlives it by a grace
    window *so that* this flag can be found in time. Sweep inside that window:
    once it closes the record goes too and the route answers `404`, which is
    indistinguishable from "never enrolled". Miss it and the expiry surfaces as
    a `422` in the middle of a signature.
  - `DELETE` destroys every stored version of the reference image, not just the
    current one — `versionsDeleted` reports how many.
- **`ENROLLMENT.EXPIRING` / `ENROLLMENT.EXPIRED`** webhook event types.
- **Per-request biometric thresholds** — `policy.minSimilarity` and
  `policy.minLivenessConfidence` let a transaction demand more confidence than
  the account default. They only tighten: a value below the tenant minimum is
  rejected with `400` naming the current floor rather than silently ignored.
  Percentages (`95`) and fractions (`0.95`) both pass through untouched.
- **Advance surface brought in line with the API** — the `confirm_signer` and
  `complete_document_photo` actions, plus `cpfCnpj`, `documentImage`,
  `documentType`, `deviceInfo` and the four sandbox scores
  (`sandboxSimilarity`, `sandboxLivenessConfidence`, `sandboxBrightness`,
  `sandboxSharpness`). The document-photo fallback flow was previously not
  reachable from any SDK.
- **`errorCode` / `errorDetail` / `retryable` / `fallback` on the advance
  response.** This is the one to read if you integrate biometrics: a rejected
  step returns **200** with the session still `ACTIVE` and the reason in the
  body, not as an HTTP error. Code that only branches on the status — or only
  catches exceptions — reads a rejection as a success. Emitted today:
  `BIOMETRIC_MATCH_FAILED`, `LIVENESS_NOT_COMPLETED`, `DOCUMENT_QUALITY_LOW`,
  `DOCUMENT_MATCH_FAILED` and the `SERPRO_*` family.
- **`referenceImage` on session creation** — a per-transaction reference face,
  which allows signing without a prior enrolment.

## [2.1.0] - 2026-08-20

### Added

- **`signingSessions.link(sessionId)`** — `POST /v1/signing-sessions/{sessionId}/link`. The endpoint has
  been in the API and documented in the OpenAPI spec all along, but no SDK in any
  language exposed it, so there was no supported way to recover a signing link
  once the create response was gone.
  - A signing link is single-use: after the signer finishes — or the embed token
    is otherwise consumed — reopening the same URL returns
    `401 Embed token has been consumed`. This mints a new one **without creating
    another transaction and without consuming quota**.
  - Works for standalone and envelope sessions alike.
  - The session must be `ACTIVE`. A completed or cancelled one returns 409: a
    link to a finished session would authenticate nothing. Reach the signed
    document through the envelope's combined stamp or the transaction download
    instead.
  - `expiresAt` is inherited from the original session and is **not** extended.
  - Sends no idempotency key, deliberately. A retry must mint a fresh URL, not
    replay one that has already been consumed.
  - **Authorises the tenant, not the end user.** The API cannot tell which of
    your users is entitled to a given link, so an application whose users share
    one tenant has to establish that itself before calling — otherwise this is a
    way for one user to obtain another's signing credential.
- `MintSigningLinkResponse` model (`sessionId`, `transactionId`, `url`, `expiresAt`, `expiresIn`).

### Changed

- **The `User-Agent` test no longer pins a version literal.** This SDK's version
  was in sync, but the assertion guarding it hard-coded the number — the same
  pattern that let the other five SDKs ship a `User-Agent` announcing a release
  nobody was running. It now compares against `package.json`, so a release that
  bumps the package and forgets `SDK_VERSION` fails instead of shipping.

## [2.0.0] - 2026-08-20

### Changed

- **BREAKING — `envelopes.addSession()` and `verification.verifyDocument()` take
  `idempotencyKey` before `options`.** Both now route through
  `requestWithIdempotency`, matching `envelopes.create()` and
  `transactions.create()`. Call sites that passed `options` positionally must
  move it one place right; named-argument callers are unaffected.

### Fixed

- **`addSession` retried without an idempotency key.** The client retries
  `{429, 500, 503}` for up to 60s, and this call sent no key — so a 500 on an
  add-session became a second signer, a second quota charge, and a second
  invite, while `create()` directly above it was already keyed. The key is now
  minted once before the retry loop, so it stays stable across attempts. Pass a
  **distinct key per signer**: the API scopes its cache by key and resolved
  path, and every signer on an envelope shares that path, so one key across the
  loop returns signer 1's response — and clientSecret — for signer 2.

- **`verifyDocument` charged the verification quota on every retry.** The
  endpoint is metered and its answer is a pure function of the submitted PDF,
  so a retry paid twice for an identical result.

## [1.8.0] - 2026-07-30

### Added

- **Envelope cancellation** — `POST /v1/envelopes/{envelopeId}/cancel` has existed since envelopes shipped and is what the Telegram bot calls, but no SDK exposed it. Consumers were left cancelling each member session by hand, which is not the same operation: it leaves the envelope's own status ACTIVE (verified against HML — an envelope whose sessions are every one CANCELLED still reports ACTIVE), costs a call per signer, and records N separate cancellations instead of one auditable terminal event.
  - Transitions every non-terminal session and its transaction to CANCELLED, then marks the envelope CANCELLED.
  - Signatures already collected are preserved and reported as `preservedSignedCount` — cancelling stops the pending signers, it never invalidates evidence already gathered.
  - Idempotent: re-cancelling returns `cancelledCount` 0 and `alreadyCancelled` true.
  - Optional `reason` is recorded in the audit trail; the API defaults it to `envelope_cancelled`.
  - Shipped in lockstep with signdocs-brasil-php 1.9.0.

### Changed

- `User-Agent` bumped to `signdocs-brasil-node/1.8.0`.

## [1.7.0] - 2026-07-29

### Added

- **`signatureUrl` and `documentFormat` on the download response.** `GET /v1/transactions/{id}/download` has always returned these for non-PDF transactions, but the model parsed only `originalUrl` / `signedUrl` and silently dropped them — so there was no way to reach a detached CAdES signature through the SDK at all. Verified against HML: the API returns six fields where the model exposed four.
  - `documentFormat` is `'pdf'` or `'generic'`, derived by the API from the uploaded bytes (not the filename).
  - `signatureUrl` is the presigned URL for the detached `.p7s`, returned **instead of** `signedUrl` when `documentFormat` is `'generic'` — a non-PDF cannot carry an embedded signature.
  - Caveat worth knowing when consuming it: the API presigns that S3 key without checking that the object exists, so a non-PDF signed under a click/OTP policy still comes back with a `signatureUrl` — one that 404s on GET, because only the digital-certificate step writes a `.p7s`. Branch on the signing policy, not on the field being set.
  - Shipped in lockstep with signdocs-brasil-php 1.8.0.

## [1.6.1] - 2026-06-25

### Changed

- API-documentation link in README now points to https://docs.signdocs.com.br (was a dead relative path).

## [1.6.0] - 2026-06-24

### Added

- `client.verification.verifyDocument(request)` — wraps the new `POST /v1/verify/document` endpoint, which inspects an uploaded PDF for embedded electronic/digital signatures. Unlike the other `verify*` methods, this endpoint is **authenticated** (Bearer JWT) and requires the `verification:write` scope; it is also **production-credentials only** (the detection backend is not provisioned in HML).
- New types `VerifyDocumentRequest`, `VerifyDocumentResponse`, `DetectedSignature`, and the `SignatureType` union (`'pades' | 'pkcs7' | 'legacy' | 'digital_certificate'`).

### Changed

- `User-Agent` bumped to `signdocs-brasil-node/1.6.0`.

## [1.5.0] - 2026-04-27

### Added

- `envelopeId?: string` on `VerificationResponse` — populated when the verified evidence belongs to a multi-signer envelope. Use it to drill back up to the envelope via `client.verification.verifyEnvelope(envelopeId)`. Omitted for standalone signing-session evidences.
- Three new webhook event types in `WebhookEventType` and `WEBHOOK_EVENT_TYPES`:
  - `ENVELOPE.CREATED` — emitted when a multi-signer envelope is created.
  - `ENVELOPE.ALL_SIGNED` — emitted when every signer has completed.
  - `ENVELOPE.EXPIRED` — emitted when an envelope expires with one or more pending signatures.

### Changed

- `User-Agent` bumped to `signdocs-brasil-node/1.5.0`.

## [1.4.1] - 2026-04-27

### Fixed

- `WebhookTestResponse` shape — was `{deliveryId, status, statusCode}`, now matches the API spec `{webhookId, testDelivery: {httpStatus, success, error?, timestamp}}`. The typed wrapper around `webhooks.test()` was returning all-empty fields against the live API. Introduced new `WebhookTestDelivery` interface (also exported). Same fix applied across the PHP SDK and the four other language SDKs in parallel.

### Changed

- `User-Agent` bumped to `signdocs-brasil-node/1.4.1`.

## [1.4.0] - 2026-04-23

### Added

- `Owner` interface — optional requester identity (`{ email?, name? }`) on `CreateSigningSessionRequest` and `CreateEnvelopeRequest`. When provided, SignDocs automatically:
  1. Emails each signer an invitation with their signing URL when `signer.email` differs from `owner.email` (case-insensitive).
  2. Emails the owner a completion notification per signer completion (and a final "all signed" message for envelopes).
  Omit `owner` to keep the traditional behavior (caller delivers signing URLs out-of-band and uses webhooks for completion state).
- `inviteSent` boolean on the create-session response (`SigningSession`) and on `EnvelopeSession`. Set to `true` when SignDocs dispatched an invitation email at creation time.

### Changed

- `User-Agent` bumped to `signdocs-brasil-node/1.4.0`.

## [1.3.0] - 2026-04-20

### Fixed

- `webhooks.list()` now returns an actual `Webhook[]` matching its declared type. Previously it returned the raw `{webhooks, count}` API envelope, so `.length`, `.map()`, and iteration all failed at runtime. The method now unwraps the envelope (and accepts a bare array defensively for test fixtures).

### Added

- `TokenCache` interface — pluggable OAuth token cache. Inject via `new SignDocsBrasilClient({ tokenCache })` to share tokens across serverless workers / fan-out processes. Default `InMemoryTokenCache` preserves pre-1.3 single-process behavior.
- `CachedToken` type and `InMemoryTokenCache` default implementation exported from the top-level entry point.
- `deriveCacheKey(clientId, baseUrl, scopes)` helper — deterministic SHA-256 cache key (first 32 hex chars, `signdocs.oauth.` prefix). Scopes are sorted and trailing slash on `baseUrl` is trimmed so equivalent configurations share a cache slot.
- `ResponseMetadata` type + `onResponse` callback on `ClientConfig` — captures `RateLimit-*`, `Deprecation`, `Sunset`, and request-ID headers from every API response. Exceptions thrown from the callback are logged (via the configured `logger`) and swallowed so observability never breaks the request path.
- Webhook event types for the NT65 INSS consignado flow:
  - `STEP.PURPOSE_DISCLOSURE_SENT` — purpose-disclosure notification delivered to the beneficiary.
  - `TRANSACTION.DEADLINE_APPROACHING` — two business days remaining until the INSS submission deadline.
- `WEBHOOK_EVENT_TYPES` readonly array and `isNt65Event(event)` helper (plus `NT65_WEBHOOK_EVENTS` set) for inspecting the canonical event catalog.

### Changed

- `AuthHandler.getAccessToken()` now reads from and writes to the configured `TokenCache`. Cache keys are derived deterministically from `clientId + baseUrl + scopes` (SHA-256 truncated to 32 chars) so the same credentials reuse the same cached token across process boundaries.
- `AuthHandler.invalidate()` now deletes the cache entry instead of clearing an internal field.
- `User-Agent` bumped to `signdocs-brasil-node/1.3.0`.

## [1.2.0] - 2026-04-14

### Added

- `verification.verifyEnvelope(envelopeId)` — public resource method for the new `GET /v1/verify/envelope/{envelopeId}` endpoint. Returns envelope status, signers list (each with `evidenceId` for drill-down via `verification.verify()`), and consolidated download URLs.
- `EnvelopeVerificationResponse`, `EnvelopeVerificationSigner`, and `VerificationDownloadArtifact` types. For non-PDF envelopes signed with digital certificates, `downloads.consolidatedSignature` exposes a single PKCS#7 / CMS detached `.p7s` containing every signer's `SignerInfo`. For PDF envelopes, `downloads.combinedSignedPdf` exposes the merged PDF.
- `VerificationResponse.signer.cpfCnpj` and `VerificationResponse.tenantCnpj` fields (previously returned by the API but not typed by the SDK).
- `VerificationDownloadsResponse.downloads.originalDocument` and `signedSignature` fields (previously undocumented), matching the real shape the API returns.

### Changed

- `VerificationDownloadsResponse.downloads.signedSignature` is now omitted by the API when the evidence belongs to a multi-signer envelope. For standalone signing sessions (single-signer non-PDF with digital certificate) the field is still populated. To retrieve the consolidated `.p7s` for an envelope, use `verification.verifyEnvelope()` instead.

### Removed

- `VerificationDownloadsResponse.downloads.signedPdf` — the field was typed by the SDK but never actually returned by the API. No real-world consumer could have depended on it.

## [1.1.0] - 2026-03-27

### Added

- Envelopes resource (`client.envelopes`): create, get, addSession, combinedStamp — multi-signer workflows with parallel or sequential signing
- New types: CreateEnvelopeRequest, Envelope, AddEnvelopeSessionRequest, EnvelopeSession, EnvelopeSessionSummary, EnvelopeDetail, EnvelopeCombinedStampResponse

## [1.0.0] - 2026-03-02

### Added

- Full API coverage: transactions, documents, steps, signing, evidence, verification, users, webhooks, document groups, health
- OAuth2 `client_credentials` authentication with client secret
- Private Key JWT (ES256) authentication with `client_assertion`
- Automatic token caching with 30-second refresh buffer
- Concurrent token request coalescing
- Auto-pagination via `listAutoPaginate()` async generator on transactions
- Exponential backoff retry with jitter (429, 500, 503)
- Retry-After header support
- Idempotency keys (auto-generated UUID) on POST requests
- Typed exceptions for all HTTP error codes (RFC 7807 Problem Details)
- Webhook signature verification (HMAC-SHA256, constant-time comparison)
- Configurable base URL, timeout, max retries, and scopes
- Zero runtime dependencies (uses native `fetch`)
- Full TypeScript type definitions
