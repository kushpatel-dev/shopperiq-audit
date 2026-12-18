-- CreateTable
CREATE TABLE "Website" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "origin" TEXT NOT NULL,
    "hostname" TEXT NOT NULL,
    "platform" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Audit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "websiteId" TEXT NOT NULL,
    "visitorId" TEXT NOT NULL,
    "requestedUrl" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "stage" TEXT NOT NULL DEFAULT 'queued',
    "progress" INTEGER NOT NULL DEFAULT 0,
    "steps" JSONB NOT NULL DEFAULT [],
    "warnings" JSONB NOT NULL DEFAULT [],
    "error" TEXT,
    "platform" TEXT,
    "platformEvidence" TEXT,
    "vertical" TEXT,
    "overallScore" INTEGER,
    "coverage" INTEGER,
    "insights" JSONB,
    "startedAt" DATETIME,
    "completedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Audit_websiteId_fkey" FOREIGN KEY ("websiteId") REFERENCES "Website" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AuditCategory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "auditId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "weight" REAL NOT NULL,
    "score" INTEGER,
    "coverage" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditCategory_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "Audit" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AuditFinding" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "auditId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "score" INTEGER,
    "weight" REAL NOT NULL,
    "explanation" TEXT NOT NULL,
    "businessImpact" TEXT NOT NULL,
    "recommendation" TEXT NOT NULL,
    "priority" TEXT,
    "position" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditFinding_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "Audit" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AuditFinding_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "AuditCategory" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ScanEvidence" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "auditId" TEXT NOT NULL,
    "findingId" TEXT,
    "kind" TEXT NOT NULL,
    "url" TEXT,
    "detail" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ScanEvidence_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "Audit" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ScanEvidence_findingId_fkey" FOREIGN KEY ("findingId") REFERENCES "AuditFinding" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Product" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "auditId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "descriptionLength" INTEGER NOT NULL,
    "imageCount" INTEGER NOT NULL,
    "category" TEXT,
    "attributes" JSONB NOT NULL,
    "variantCount" INTEGER NOT NULL,
    "price" REAL,
    "currency" TEXT,
    "availability" TEXT,
    "hasStructuredData" BOOLEAN,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Product_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "Audit" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AuditRecommendation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "auditId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "findingKey" TEXT,
    "title" TEXT NOT NULL,
    "detail" TEXT NOT NULL,
    "basis" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditRecommendation_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "Audit" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Lead" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "auditId" TEXT,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "websiteUrl" TEXT NOT NULL,
    "service" TEXT NOT NULL,
    "message" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Lead_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "Audit" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Website_origin_key" ON "Website"("origin");

-- CreateIndex
CREATE INDEX "Website_hostname_idx" ON "Website"("hostname");

-- CreateIndex
CREATE INDEX "Audit_visitorId_createdAt_idx" ON "Audit"("visitorId", "createdAt");

-- CreateIndex
CREATE INDEX "Audit_websiteId_createdAt_idx" ON "Audit"("websiteId", "createdAt");

-- CreateIndex
CREATE INDEX "Audit_status_idx" ON "Audit"("status");

-- CreateIndex
CREATE UNIQUE INDEX "AuditCategory_auditId_key_key" ON "AuditCategory"("auditId", "key");

-- CreateIndex
CREATE INDEX "AuditFinding_categoryId_idx" ON "AuditFinding"("categoryId");

-- CreateIndex
CREATE INDEX "AuditFinding_auditId_status_idx" ON "AuditFinding"("auditId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AuditFinding_auditId_key_key" ON "AuditFinding"("auditId", "key");

-- CreateIndex
CREATE INDEX "ScanEvidence_auditId_kind_idx" ON "ScanEvidence"("auditId", "kind");

-- CreateIndex
CREATE INDEX "ScanEvidence_findingId_idx" ON "ScanEvidence"("findingId");

-- CreateIndex
CREATE INDEX "Product_auditId_idx" ON "Product"("auditId");

-- CreateIndex
CREATE INDEX "AuditRecommendation_auditId_kind_position_idx" ON "AuditRecommendation"("auditId", "kind", "position");

-- CreateIndex
CREATE INDEX "Lead_createdAt_idx" ON "Lead"("createdAt");

-- CreateIndex
CREATE INDEX "Lead_email_idx" ON "Lead"("email");
