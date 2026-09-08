import type { Severity } from "../types";

export interface RuleConfig {
  enabled: boolean;
  severity: Severity;
  limit?: number;
}

export interface CleanCodeConfig {
  version: number;
  rules: Record<string, RuleConfig>;
  exclude: string[];
  /** دمج هويات المطورين (اختياري). */
  developers?: { displayName: string; emails: string[] }[];
}

export const CONFIG_FILENAME = ".clean-code-tracker.json";
export const LOCAL_CONFIG_FILENAME = ".clean-code-tracker.local.json";
