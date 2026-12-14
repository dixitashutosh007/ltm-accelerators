import { type ClientSchema, a, defineData } from '@aws-amplify/backend';
import { manageResilienceAssessmentFunction } from '../functions/manage-resilience-assessment/resource';
import { manageResilienceEvidenceFunction } from '../functions/manage-resilience-evidence/resource';
import { manageFinOpsAssessmentFunction } from '../functions/manage-finops-assessment/resource';
import { manageSovereignAssessmentFunction } from '../functions/manage-sovereign-assessment/resource';
import { retentionSweepFunction } from '../functions/retention-sweep/resource';
import { manageCostAssessmentFunction } from '../functions/manage-cost-assessment/resource';
import { manageSessionFunction } from '../functions/manage-session/resource';
import { costIqReportFunction } from '../functions/cost-iq-report/resource';
import { sovereignIqReportFunction } from '../functions/sovereign-iq-report/resource';
import { sovereignIqNarrativeFunction } from '../functions/sovereign-iq-narrative/resource';
import { costIqNarrativeFunction } from '../functions/cost-iq-narrative/resource';
import { costIqNarrativeWorkerFunction } from '../functions/cost-iq-narrative-worker/resource';
import { finopsIqReportFunction } from '../functions/finops-iq-report/resource';

/**
 * Defines DynamoDB tables via Amplify Data Schema:
 * 1. Accelerator: Registry of accelerators (Q&A vs Q&A + Scoring)
 * 2. QuestionBank: Versioned questions for each accelerator
 * 3. ScoringModel: Private scoring models, weights, and rules
 * 4. AssessmentSubmission: Client answers and computed boardroom results
 * 5. ResilienceEvidence: Governed evidence metadata and validation lifecycle for Resilience IQ
 * 6. UserAllowlist: Pre-approved email directory with RBAC roles
 * 7. FinOpsIqAssessment: saved FinOps IQ assessments (request, consultant notes, server-computed result)
 * 8. SovereignIqAssessment: saved Sovereign IQ v4 assessments (same shape, no logo)

 */
const schema = a.schema({
  Accelerator: a
    .model({
      acceleratorId: a.string().required(),
      name: a.string().required(),
      category: a.string(),
      description: a.string(),
      hasScoringEngine: a.boolean().required(),
      status: a.string().required(),
      version: a.string().required(),
      themeConfig: a.json()
    })
    .authorization(allow => [
      allow.group('Admin').to(['create', 'read', 'update', 'delete']),
      allow.group('Consultant').to(['read']),
      allow.authenticated().to(['read'])
    ]),

  QuestionBank: a
    .model({
      acceleratorId: a.string().required(),
      version: a.string().required(),
      publicQuestionsJson: a.string().required(),
      isPublished: a.boolean().required()
    })
    .authorization(allow => [
      allow.group('Admin').to(['create', 'read', 'update', 'delete']),
      allow.group('Consultant').to(['read']),
      allow.authenticated().to(['read'])
    ]),

  ScoringModel: a
    .model({
      acceleratorId: a.string().required(),
      version: a.string().required(),
      signalsJson: a.string().required(),
      benchmarksJson: a.string().required(),
      dependenciesJson: a.string(),
      isPublished: a.boolean().required()
    })
    .authorization(allow => [
      allow.group('Admin').to(['create', 'read', 'update', 'delete']),
      allow.group('Consultant').to(['read'])
    ]),

  ResilienceAssessment: a
    .model({
      assessmentId: a.string().required(),
      clientName: a.string().required(),
      clientSector: a.string(),
      respondentEmail: a.string().required(),
      status: a.string().required(),
      questionBankVersion: a.string().required(),
      scoringModelVersion: a.string().required(),
      decisionTreeVersion: a.string().required(),
      blueprintEngineVersion: a.string().required(),
      executiveReportVersion: a.string().required(),
      engineVersion: a.string().required(),
      answersJson: a.string().required(),
      resultJson: a.string(),
      decisionLogJson: a.string(),
      recommendationSensitivityJson: a.string(),
      startedAt: a.datetime().required(),
      completedAt: a.datetime(),
      finalizedAt: a.datetime(),
      // Epoch seconds 24 months after the last change; DynamoDB time to live deletes the record then.
      expiresAt: a.integer()
    })
    .authorization(allow => [
      allow.groups(['Admin', 'Consultant']).to(['create', 'read', 'update'])
    ]),

  CostIqAssessment: a
    .model({
      assessmentId: a.string().required(),
      acceleratorId: a.string().required(),
      releaseId: a.string().required(),
      methodologyVersion: a.string().required(),
      status: a.string().required(),
      clientName: a.string(),
      clientSector: a.string(),
      clientCurrency: a.string(),
      // From the caller's token (CQ1). Records saved before then have none and are visible to Admins only.
      respondentEmail: a.string(),
      selectedAreasJson: a.string().required(),
      answersJson: a.string().required(),
      subjectiveJson: a.string(),
      resultJson: a.string(),
      startedAt: a.datetime().required(),
      updatedAt: a.datetime().required(),
      completedAt: a.datetime(),
      // The FinOps IQ result this assessment uses as its cloud line (CQ3b, shared value model stage 2): the versioned summary
      // only, as it was when linked, and the id of the FinOps IQ assessment it came from.
      finopsAssessmentId: a.string(),
      finopsSummaryJson: a.string(),
      // Non-cloud lever evidence the consultant recorded from the client's own figures (CQ4); the report sizes the lever from it.
      leverEvidenceJson: a.string(),
      // WP2 B-3 Part 1: the consultant's confirmation of an exact spend outside its band (or in a currency the band cannot be
      // compared with), bound to the amount, currency and band, with the confirming consultant and the server time.
      spendConfirmationJson: a.string(),
      // AI narrative (CQ8): the consultant's per-engagement switch and the last narrative that passed the grounding check.
      aiEnabled: a.boolean(),
      narrativeJson: a.string(),
      // Phase 2 increment 1 (D2): the calculation revisions the reports are built from, written by the server at completion
      // and with each later change to the sizing inputs (compressed JSON, calculation.ts). Kept on the record so it shares
      // its retention and deletion.
      calculationsJson: a.string(),
      // Epoch seconds 24 months after the last change; DynamoDB time to live deletes the record then.
      expiresAt: a.integer(),
      // WP3 soft delete (OWN-3, OD-2, OD-6): when, by whom and why it was deleted; cleared when an Admin restores it.
      deletedAt: a.datetime(),
      deletedBy: a.string(),
      deletionReason: a.string(),
      // WP3 audit outbox: audit events written atomically with the change they record, until delivered to CostIqAuditEvent.
      auditOutboxJson: a.string(),
      // WP3 review (finding 5): the token of the narrative generation now pending, set by the request that started it and
      // cleared by its outcome, by a newer request, by switching AI off and by deletion. The worker writes only while it matches.
      narrativeGenerationId: a.string()
    })
    .identifier(['assessmentId'])
    // Only the Cost IQ services read or write it (schema-level allow.resource below); they check the caller's group and
    // ownership and remove consultant-level data for readers outside the Consultant group. WP3 (AC-03, K-3): the Admin
    // group's direct read is removed, because it returned every field, consultant-level evidence and feasibility included.
    .authorization(allow => [allow.group('Admin').to([])]),

  // WP3 (K-7; OWN-2, OWN-3, OD-6): the Cost IQ audit trail. Append-only: the services only create and read events
  // (manage-cost-assessment/audit.ts), and no group may reach it directly. Each event keeps for 24 months (OD-7).
  CostIqAuditEvent: a
    .model({
      eventId: a.string().required(),
      assessmentId: a.string().required(),
      action: a.string().required(),
      actorEmail: a.string().required(),
      actorRoles: a.string().required(),
      at: a.datetime().required(),
      reason: a.string(),
      beforeJson: a.string(),
      afterJson: a.string(),
      calculationRevision: a.integer(),
      expiresAt: a.integer().required()
    })
    .identifier(['eventId'])
    .authorization(allow => [allow.group('Admin').to([])]),

  AssessmentSubmission: a
    .model({
      acceleratorId: a.string().required(),
      clientName: a.string().required(),
      clientSector: a.string(),
      clientCurrency: a.string(),
      respondentEmail: a.string().required(),
      answersJson: a.string().required(),
      computedResultsJson: a.string().required()
    })
    .authorization(allow => [
      allow.group('Admin').to(['create', 'read', 'update', 'delete']),
      allow.group('Consultant').to(['create', 'read', 'update', 'delete']),
      allow.owner().to(['create', 'read'])
    ]),

  ResilienceEvidence: a
    .model({
      assessmentId: a.string().required(),
      evidenceId: a.string().required(),
      evidence: a.string().required(),
      type: a.string().required(),
      status: a.string().required(),
      purpose: a.string().required(),
      validationCriteriaJson: a.string().required(),
      affectedGapsJson: a.string().required(),
      affectsRecommendation: a.boolean().required(),
      evidenceLocation: a.string(),
      evidenceChecksum: a.string(),
      evidenceFileKey: a.string(),
      evidenceFileName: a.string(),
      validationOutcome: a.string(),
      submittedBy: a.string(),
      validatedBy: a.string(),
      validatedAt: a.datetime(),
      rejectedReason: a.string()
    })
    .authorization(allow => [
      allow.group('Admin').to(['create', 'read', 'update', 'delete']),
      allow.group('Consultant').to(['create', 'read', 'update', 'delete'])
    ]),

  // Read and written only by the manage-finops-assessment Lambda, which checks ownership from the caller's JWT.
  FinOpsIqAssessment: a
    .model({
      assessmentId: a.string().required(),
      clientName: a.string().required(),
      clientSector: a.string(),
      respondentEmail: a.string().required(),
      status: a.string().required(),
      mode: a.string().required(),
      engineVersion: a.string().required(),
      requestJson: a.string().required(),
      consultantNotes: a.string(),
      // The client's logo (PNG or JPEG data URL, about 100 KB at most) for the report cover.
      clientLogo: a.string(),
      resultJson: a.string(),
      startedAt: a.datetime().required(),
      completedAt: a.datetime(),
      archivedAt: a.datetime(),
      // Retention (M6): epoch seconds 24 months after the last change; DynamoDB time to live deletes the record then.
      expiresAt: a.integer()
    })
    .identifier(['assessmentId'])
    .authorization(allow => [
      allow.group('Admin').to(['read'])
    ]),

  SovereignIqAssessment: a
    .model({
      assessmentId: a.string().required(),
      clientName: a.string().required(),
      clientSector: a.string(),
      respondentEmail: a.string().required(),
      status: a.string().required(),
      mode: a.string().required(),
      engineVersion: a.string().required(),
      requestJson: a.string().required(),
      consultantNotes: a.string(),
      resultJson: a.string(),
      // AI narrative (PLAN S9): the consultant's per-engagement switch and the last grounded run.
      aiEnabled: a.boolean(),
      narrativeJson: a.string(),
      startedAt: a.datetime().required(),
      completedAt: a.datetime(),
      archivedAt: a.datetime(),
      // Epoch seconds 24 months after the last change; DynamoDB time to live deletes the record then.
      expiresAt: a.integer()
    })
    .identifier(['assessmentId'])
    .authorization(allow => [
      allow.group('Admin').to(['read'])
    ]),

  SavedSession: a
    .model({
      sessionId: a.string().required(),
      accelerator: a.string().required(),
      ownerEmail: a.string().required(),
      title: a.string().required(),
      status: a.string().required(),
      stage: a.string(),
      percent: a.integer(),
      // The accelerator's own snapshot, opaque to the service.
      payloadJson: a.string().required(),
      // Epoch seconds 90 days after the last save; DynamoDB time to live deletes the record then.
      expiresAt: a.integer()
    })
    .identifier(['sessionId'])
    .authorization(allow => [
      allow.group('Admin').to(['read'])
    ]),

  UserAllowlist: a
    .model({
      email: a.string().required(),
      role: a.string().required(), // 'Admin' | 'Consultant'
      addedBy: a.string(),
      notes: a.string()
    })
    .authorization(allow => [
      allow.group('Admin').to(['create', 'read', 'update', 'delete'])
    ])
})
.authorization(allow => [
  allow.resource(manageResilienceAssessmentFunction).to(['query', 'mutate']),
  allow.resource(manageResilienceEvidenceFunction).to(['query', 'mutate']),
  allow.resource(manageFinOpsAssessmentFunction).to(['query', 'mutate']),
  allow.resource(manageSovereignAssessmentFunction).to(['query', 'mutate']),
  allow.resource(manageSessionFunction).to(['query', 'mutate']),
  allow.resource(manageCostAssessmentFunction).to(['query', 'mutate']),
  allow.resource(retentionSweepFunction).to(['query', 'mutate']),
  allow.resource(sovereignIqReportFunction).to(['query']),
  allow.resource(costIqReportFunction).to(['query']),
  allow.resource(sovereignIqNarrativeFunction).to(['query', 'mutate']),
  allow.resource(costIqNarrativeFunction).to(['query', 'mutate']),
  allow.resource(costIqNarrativeWorkerFunction).to(['query', 'mutate']),
  // The report reads completed assessments only.
  allow.resource(finopsIqReportFunction).to(['query'])
]);

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: 'userPool'
  }
});
