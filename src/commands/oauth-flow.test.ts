import { describe, expect, it, vi } from "vitest";
import type { RuntimeEnv } from "../runtime.js";
import type { WizardPrompter } from "../wizard/prompts.js";
import { createVpsAwareOAuthHandlers } from "./oauth-flow.js";

function createParams(overrides?: Partial<Parameters<typeof createVpsAwareOAuthHandlers>[0]>) {
  const text = vi.fn(
    async () => "http://localhost:1455/auth/callback?code=test-code&state=test-state",
  );
  const progress = { stop: vi.fn(), update: vi.fn() };
  const prompter = { text } as unknown as WizardPrompter;
  const runtime = { log: vi.fn(), error: vi.fn(), exit: vi.fn() } as unknown as RuntimeEnv;

  return {
    isRemote: true,
    prompter,
    runtime,
    spin: progress,
    openUrl: vi.fn(async () => {}),
    localBrowserMessage: "Complete sign-in in browser…",
    ...overrides,
  };
}

describe("createVpsAwareOAuthHandlers", () => {
  it("starts manual code input immediately for remote auth", async () => {
    const params = createParams();
    const handlers = createVpsAwareOAuthHandlers(params);

    await handlers.onAuth({ url: "https://auth.openai.com/oauth/authorize?state=test-state" });

    expect(params.spin.stop).toHaveBeenCalledWith("OAuth URL ready");
    expect(params.runtime.log).toHaveBeenCalledWith(
      expect.stringContaining("https://auth.openai.com/oauth/authorize?state=test-state"),
    );
    expect((params.prompter as { text: ReturnType<typeof vi.fn> }).text).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Paste the redirect URL" }),
    );
  });

  it("reuses the same manual input promise for onManualCodeInput and onPrompt", async () => {
    const params = createParams();
    const handlers = createVpsAwareOAuthHandlers(params);

    await handlers.onAuth({ url: "https://auth.openai.com/oauth/authorize?state=test-state" });

    expect(handlers.onManualCodeInput).toBeTypeOf("function");
    const manualValue = await handlers.onManualCodeInput?.();
    const promptValue = await handlers.onPrompt({
      message: "Paste the authorization code (or full redirect URL):",
    });

    expect(manualValue).toBe("http://localhost:1455/auth/callback?code=test-code&state=test-state");
    expect(promptValue).toBe(manualValue);
    expect((params.prompter as { text: ReturnType<typeof vi.fn> }).text).toHaveBeenCalledTimes(1);
  });
});
