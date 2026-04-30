// Phase 2用スタブ: Anthropic APIによるAI判断
// Phase 1ではルールベース判定のみ使用し、このモジュールは未使用

import Anthropic from "@anthropic-ai/sdk";

let client: Anthropic | null = null;

function getClient(): Anthropic {
  if (!client) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error("ANTHROPIC_API_KEY を設定してください");
    }
    client = new Anthropic({ apiKey });
  }
  return client;
}

// Phase 2: アラートの文脈分析（スタブ）
export async function analyzeAlert(
  _context: Record<string, unknown>
): Promise<string> {
  // Phase 2で実装予定
  // getClient() を使ってClaude APIでアラートの文脈を分析する
  void getClient;
  return "Phase 2で実装予定";
}

// Phase 2: ContextRuleの自動生成（スタブ）
export async function generateContextRule(
  _alertHistory: Record<string, unknown>[]
): Promise<string> {
  void getClient;
  return "Phase 2で実装予定";
}
