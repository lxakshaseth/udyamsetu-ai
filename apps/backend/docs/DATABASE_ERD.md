# Database relationships

All records are in the private `app` schema. Lines represent foreign keys; composite same-case checks are enforced by SQL migrations.

```mermaid
erDiagram
  Case ||--o{ Assignment : caseId
  User ||--o{ Assignment : reviewerId
  User ||--o{ Assignment : assignedById
  User ||--o{ Case : ownerId
  Journey ||--o{ Case : journeyId
  RuleSet ||--o{ Case : activeRulesetId
  Case ||--o{ CaseVersion : caseId
  RuleSet ||--o{ CaseVersion : rulesetId
  User ||--o{ CaseVersion : actorId
  Case ||--o{ Turn : caseId
  User ||--o{ Turn : actorId
  Case ||--o{ FactEvent : caseId
  Turn ||--o{ FactEvent : turnId
  Document ||--o{ FactEvent : documentId
  User ||--o{ FactEvent : actorId
  FactEvent ||--o{ FactEvent : supersedesId
  Case ||--o{ Site : caseId
  Case ||--o{ Document : caseId
  User ||--o{ Document : uploadedById
  Case ||--o{ Job : caseId
  Document ||--o{ Job : documentId
  Case ||--o{ Evidence : caseId
  Document ||--o{ Evidence : documentId
  FactEvent ||--o{ Evidence : factEventId
  Site ||--o{ Evidence : siteId
  User ||--o{ Evidence : acceptedById
  Source ||--o{ Passage : sourceId
  Journey ||--o{ RuleSet : journeyId
  User ||--o{ RuleSet : createdById
  User ||--o{ RuleSet : reviewedById
  RuleSet ||--o{ Rule : rulesetId
  Rule ||--o{ RulePassage : ruleId
  Passage ||--o{ RulePassage : passageId
  Case ||--o{ Evaluation : caseId
  RuleSet ||--o{ Evaluation : rulesetId
  Evaluation ||--o{ RequirementResult : evaluationId
  Rule ||--o{ RequirementResult : ruleId
  Site ||--o{ RequirementResult : siteId
  Case ||--o{ Export : caseId
  Evaluation ||--o{ Export : evaluationId
  User ||--o{ Export : generatedById
  Case ||--o{ Escalation : caseId
  Evaluation ||--o{ Escalation : evaluationId
  User ||--o{ Escalation : raisedById
  Assignment ||--o{ Escalation : assignmentId
  Escalation ||--o{ ReviewAction : escalationId
  User ||--o{ ReviewAction : reviewerId
  Assignment ||--o{ ReviewAction : assignmentId
  User ||--o{ AuditLog : actorId
  Case ||--o{ AuditLog : caseId
  User ||--o{ IdempotencyKey : actorId
  Case ||--o{ IdempotencyKey : caseId
```

CaseVersion is keyed by case and revision. RulePassage joins rules to source passages. Additional cross-case integrity checks are defined in SQL.
