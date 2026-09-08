import type { Severity } from "../types";

export interface RuleConfig {
  enabled: boolean;
  severity: Severity;
  /** الحد الأقصى المسموح (للقواعد الرقمية). */
  limit?: number;
  /** خيارات إضافية خاصة بالقاعدة. */
  options?: Record<string, number | boolean>;
}

export interface CleanCodeConfig {
  version: number;
  rules: Record<RuleId, RuleConfig>;
  exclude: string[];
  /** دمج هويات المطورين (اختياري). */
  developers?: { displayName: string; emails: string[] }[];
}

export const CONFIG_FILENAME = ".clean-code-tracker.json";
export const LOCAL_CONFIG_FILENAME = ".clean-code-tracker.local.json";

export const RULE_IDS = [
  "maxFunctionLines",
  "maxFileLines",
  "maxParameters",
  "maxComplexity",
  "maxNestingDepth",
  "detectDuplicateCode",
  "detectUnusedCode",
  "requireClearVariableNames",
  "requireErrorHandling",
  "forbidEmptyCatchBlocks",
  "forbidHardcodedSecrets",
  "forbidDebugStatements",
  "requireSingleResponsibility",
  "requireDocumentationForComplexCode",
] as const;

export type RuleId = (typeof RULE_IDS)[number];

export const RULE_TITLES: Record<RuleId, string> = {
  maxFunctionLines: "دالة طويلة",
  maxFileLines: "ملف كبير",
  maxParameters: "معاملات كثيرة",
  maxComplexity: "تعقيد مرتفع",
  maxNestingDepth: "تداخل عميق",
  detectDuplicateCode: "كود مكرر",
  detectUnusedCode: "كود غير مستخدم",
  requireClearVariableNames: "اسم غير واضح",
  requireErrorHandling: "غياب معالجة الأخطاء",
  forbidEmptyCatchBlocks: "كتلة catch فارغة",
  forbidHardcodedSecrets: "سر مكتوب في الكود",
  forbidDebugStatements: "عبارة تصحيح",
  requireSingleResponsibility: "مسؤولية متعددة",
  requireDocumentationForComplexCode: "منطق معقد بدون توثيق",
};
