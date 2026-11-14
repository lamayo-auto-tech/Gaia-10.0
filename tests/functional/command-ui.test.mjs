import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { chromium, expect } from "@playwright/test";
import { startDesktop } from "../../desktop/service.mjs";
import { testSecretStore } from "./native-fixture.mjs";

test(
  "prepare proposal gives actionable setup feedback, sends the configured model and persists the returned draft",
  { timeout: 90000 },
  async () => {
    const root = await mkdtemp(join(tmpdir(), "gaia-command-ui-"));
    let service,
      browser,
      mode = "clarify",
      controlPlan,
      finish;
    const calls = [];
    let audioCalls = 0,
      openAiCalls = 0,
      openAiCode = "insufficient_quota";
    const day = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "America/Sao_Paulo",
    }).format(new Date());
    const intent = {
      intent: "clarify",
      reply: "Qual período você deseja?",
      questions: ["Qual é a data final?"],
      blueprint: null,
      campaignId: null,
      action: null,
      dailyBudgetMinor: null,
      from: null,
      to: null,
      reason: "Falta uma informação",
    };
    const blueprint = {
      name: "Campanha por comando",
      goal: "traffic",
      currency: "BRL",
      startsOn: day,
      endsOn: day,
      landingUrl: "https://www.amazon.com.br/oferta",
      summary: "Proposta de teste para revisão",
      specialCategory: "NONE",
      platforms: [
        {
          provider: "google_ads",
          dailyBudgetMinor: "5000",
          groups: [
            {
              name: "Pesquisa",
              audience: "Pessoas procurando ofertas",
              audienceMode: "broad",
              ageMin: 18,
              ageMax: 65,
              countryCodes: ["BR"],
              locationQueries: [],
              maxCpcMinor: "100",
              keywords: [{ text: "ofertas", match: "PHRASE" }],
              negativeKeywords: [],
              ads: [
                {
                  name: "Anúncio",
                  headlines: [
                    "Conheça as ofertas",
                    "Veja os produtos",
                    "Visite nosso site",
                  ],
                  descriptions: [
                    "Conheça os produtos disponíveis.",
                    "Compare as opções no site.",
                  ],
                  primaryText: "",
                  callToAction: "LEARN_MORE",
                  imageAssetId: null,
                },
              ],
            },
          ],
        },
      ],
    };
    try {
      service = await startDesktop({
        dataRoot: root,
        secretStore: testSecretStore(),
        staticRoot: resolve("dist/public"),
        postgresRoot: resolve(
          ".local/desktop-downloads/postgres-" +
            (process.platform === "win32" ? "windows" : "linux")
        ),
        postgresToolsRoot: resolve(
          ".local/desktop-downloads/postgres-tools-" +
            (process.platform === "win32" ? "windows" : "linux")
        ),
        transport: async (url, init) => {
          if (url.startsWith("https://api.openai.com/")) {
            if (url.includes("/models"))
              return Response.json({ data: [{ id: "gpt-4.1-mini" }] });
            openAiCalls++;
            return Response.json(
              {
                error: { code: openAiCode, message: "private-upstream-error" },
              },
              { status: 429, headers: { "Retry-After": "31" } }
            );
          }
          assert(url.startsWith("https://generativelanguage.googleapis.com/"));
          if (!url.includes(":generateContent"))
            return Response.json({
              models: [
                {
                  name: "models/fixture-text",
                  supportedGenerationMethods: ["generateContent"],
                },
              ],
            });
          const body = JSON.parse(init.body);
          if (body.contents?.[0]?.parts?.some(p => p.inlineData)) {
            audioCalls++;
            return Response.json({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        text: JSON.stringify({
                          text: "Prepare meu pedido ditado para revisão.",
                        }),
                      },
                    ],
                  },
                },
              ],
            });
          }
          calls.push(body);
          assert.equal(
            new Headers(init.headers).get("x-goog-api-key"),
            "fixture-only-key"
          );
          if (mode === "reject")
            return Response.json(
              { error: { message: "private-provider-details" } },
              { status: 401 }
            );
          if (mode === "clarify")
            await new Promise(resolve => {
              finish = resolve;
            });
          return Response.json({
            candidates: [
              {
                finishReason: "STOP",
                content: {
                  parts: [
                    {
                      text: JSON.stringify(
                        mode === "control"
                          ? {
                              ...intent,
                              intent: "control_campaign",
                              campaignId: controlPlan,
                              action: "pause",
                              questions: [],
                            }
                          : mode === "create"
                            ? {
                                ...intent,
                                intent: "create_campaign",
                                questions: [],
                                blueprint,
                              }
                            : intent
                      ),
                    },
                  ],
                },
              },
            ],
          });
        },
      });
      browser = await chromium.launch({
        ...(process.env.CHROMIUM_EXECUTABLE_PATH
          ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH }
          : existsSync("/usr/bin/chromium")
            ? { executablePath: "/usr/bin/chromium" }
            : {}),
        args: process.platform === "linux" ? ["--no-sandbox"] : [],
      });
      const page = await browser.newPage();
      await page.addInitScript(() => {
        globalThis.window.__voiceEvents = [];
        Object.defineProperty(globalThis, "speechSynthesis", {
          value: {
            getVoices: () => [
              { voiceURI: "fixture-pt", name: "Voz de teste", lang: "pt-BR" },
            ],
            addEventListener() {},
            removeEventListener() {},
            cancel() {
              globalThis.window.__voiceEvents.push({ type: "stop" });
            },
            speak(u) {
              globalThis.window.__voiceEvents.push({
                type: "speak",
                text: u.text,
                rate: u.rate,
                voice: u.voice?.voiceURI,
              });
            },
          },
          configurable: true,
        });
        globalThis.window.SpeechSynthesisUtterance = class {
          constructor(text) {
            this.text = text;
          }
        };
        globalThis.__stoppedMicrophones = 0;
        if (globalThis.navigator.mediaDevices)
          globalThis.navigator.mediaDevices.getUserMedia = async () => {
            if (globalThis.__deferMicrophone)
              return new Promise(resolve => {
                globalThis.__grantMicrophone = () =>
                  resolve({
                    getTracks: () => [
                      {
                        stop() {
                          globalThis.__stoppedMicrophones++;
                        },
                      },
                    ],
                  });
              });
            throw new globalThis.DOMException("denied", "NotAllowedError");
          };
      });
      await page.route("**/api/v1/auth/register", route =>
        route.continue({
          headers: {
            ...route.request().headers(),
            "X-Gaia-Bootstrap-Token": service.bootstrapToken,
          },
        })
      );
      await page.goto(service.origin);
      await page
        .getByLabel("Seu nome", { exact: true })
        .fill("Pessoa do comando");
      await page
        .getByLabel("E-mail", { exact: true })
        .fill("command-ui@example.invalid");
      await page
        .getByLabel("Senha", { exact: true })
        .fill("Command-ui-password-2026!");
      await page
        .getByLabel("Repita a senha", { exact: true })
        .fill("Command-ui-password-2026!");
      await page
        .getByLabel("Nome do seu espaço de trabalho", { exact: true })
        .fill("Espaço de teste");
      await page
        .getByRole("button", { name: "Criar conta e começar", exact: true })
        .click();
      const nav = name =>
        page.getByRole("navigation").getByRole("button", { name, exact: true });
      await expect(
        page.getByRole("heading", { name: "Visão geral", exact: true })
      ).toBeVisible();
      await nav("Campanhas").click();
      const prepare = () =>
        page.getByRole("button", { name: /^Preparar proposta/ });
      await expect(prepare()).toBeEnabled();
      await prepare().click();
      await expect(page.getByRole("alert")).toContainText(
        "selecione um modelo"
      );
      await expect(page.getByRole("alert")).toBeInViewport();
      assert.equal(calls.length, 0);
      await page
        .getByRole("button", { name: "Abrir conexões", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Adicionar conexão", exact: true })
        .click();
      await page.getByLabel("Serviço", { exact: true }).selectOption("gemini");
      await page
        .getByLabel("Nome para identificar a conexão", { exact: true })
        .fill("IA do teste");
      await page
        .getByLabel("Chave de API do Gemini", { exact: true })
        .fill("fixture-only-key");
      await page
        .getByRole("button", { name: "Salvar credenciais", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Verificar conexão", exact: true })
        .click();
      await expect(
        page.getByLabel("Modelo para IA do teste", { exact: true })
      ).toBeVisible();
      await nav("Campanhas").click();
      await prepare().click();
      await expect(page.getByRole("alert")).toContainText(
        "selecione um modelo"
      );
      assert.equal(calls.length, 0);
      await nav("Conexões").click();
      await page
        .getByLabel("Modelo para IA do teste", { exact: true })
        .selectOption("models/fixture-text");
      await expect(
        page.getByText("Modelo selecionado.", { exact: true })
      ).toBeVisible();
      await nav("Campanhas").click();
      await prepare().click();
      await expect(page.getByRole("alert")).toContainText("Escreva ou dite");
      assert.equal(
        await page
          .getByLabel("Seu pedido", { exact: true })
          .getAttribute("maxlength"),
        "6000"
      );
      await page
        .getByLabel("Seu pedido", { exact: true })
        .fill(
          "Prepare uma campanha com orçamento diário de R$ 50 para o meu site."
        );
      await prepare().click();
      await expect(
        page.getByRole("button", { name: "Preparando proposta…", exact: true })
      ).toBeDisabled();
      await expect.poll(() => calls.length).toBe(1);
      assert.equal(
        calls[0].generationConfig.responseMimeType,
        "application/json"
      );
      finish();
      await expect(page.getByText(intent.reply, { exact: true })).toBeVisible();
      await expect(prepare()).toBeEnabled();
      await page.getByText("Assistente de voz", { exact: true }).click();
      await page
        .getByLabel("Voz para ouvir a resposta", { exact: true })
        .selectOption("fixture-pt");
      await page
        .getByLabel("Velocidade de leitura", { exact: true })
        .selectOption("1.2");
      await page
        .getByRole("button", { name: "Ouvir resposta", exact: true })
        .click();
      const spoken = await page.evaluate(() =>
        globalThis.window.__voiceEvents.find(e => e.type === "speak")
      );
      assert.equal(spoken.text, intent.reply);
      assert.equal(spoken.rate, 1.2);
      assert.equal(spoken.voice, "fixture-pt");
      await page
        .getByRole("button", { name: "Parar leitura", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Gravar meu pedido", exact: true })
        .click();
      await expect(page.getByRole("alert")).toContainText(
        "permissão de microfone"
      );
      await page
        .getByLabel("Ou selecione um arquivo de áudio", { exact: true })
        .setInputFiles({
          name: "pedido.wav",
          mimeType: "audio/wav",
          buffer: Buffer.from("RIFFfixture-audio-content-2026"),
        });
      await page
        .getByRole("checkbox", { name: /Autorizo enviar este áudio/ })
        .check();
      await page
        .getByRole("button", {
          name: "Transcrever para o comando",
          exact: true,
        })
        .click();
      await expect(page.getByLabel("Seu pedido", { exact: true })).toHaveValue(
        "Prepare meu pedido ditado para revisão."
      );
      assert.equal(audioCalls, 1);
      assert.equal(calls.length, 1);
      await page.evaluate(() => {
        globalThis.__deferMicrophone = true;
      });
      await page
        .getByRole("button", { name: "Gravar meu pedido", exact: true })
        .click();
      await expect
        .poll(() => page.evaluate(() => typeof globalThis.__grantMicrophone))
        .toBe("function");
      await nav("Conexões").click();
      await page.evaluate(() => globalThis.__grantMicrophone());
      await expect
        .poll(() => page.evaluate(() => globalThis.__stoppedMicrophones))
        .toBe(1);
      await nav("Campanhas").click();
      await page
        .getByLabel("Seu pedido", { exact: true })
        .fill("Prepare a campanha com os detalhes informados.");
      mode = "reject";
      await prepare().click();
      await expect(page.getByRole("alert")).toContainText("credencial");
      assert(
        !(await page.locator("body").innerText()).includes(
          "private-provider-details"
        )
      );
      await expect(prepare()).toBeEnabled();
      mode = "create";
      await prepare().click();
      await expect(
        page.getByRole("heading", { name: blueprint.name, exact: true })
      ).toBeVisible();
      await expect(
        page.getByText(
          "Rascunho criado. Revise o plano, selecione as contas e solicite aprovação antes de publicar.",
          { exact: true }
        )
      ).toBeVisible();
      const firstName = blueprint.name;
      blueprint.name = "Outra campanha de teste";
      await prepare().click();
      await expect(
        page.getByRole("heading", { name: blueprint.name, exact: true })
      ).toBeVisible();
      // Obtain the existing plan id from its actual API response, never infer a UUID.
      const plansResponse = page.waitForResponse(
        r => r.url().endsWith("/plans") && r.request().method() === "GET"
      );
      await page.reload();
      await nav("Campanhas").click();
      const plans = (await (await plansResponse).json()).items;
      controlPlan = plans.find(p => p.blueprint.name === firstName).id;
      mode = "control";
      await page
        .getByLabel("Seu pedido", { exact: true })
        .fill("Pause a primeira campanha, após minha revisão.");
      await prepare().click();
      const review = page.getByRole("button", {
        name: "Revisar ação proposta",
        exact: true,
      });
      await expect(review).toBeVisible();
      await review.click();
      await expect(page.getByRole("alert")).toContainText(
        "Selecione os destinos"
      );
      await page
        .getByRole("checkbox", {
          name: /Google Ads · Conta ainda não vinculada/,
        })
        .check();
      const scopedRequest = page.waitForRequest(
        r =>
          r.url().includes("/plans/" + controlPlan + "/action-review") &&
          r.method() === "POST"
      );
      await review.click();
      assert.equal(
        (await scopedRequest).postDataJSON().destinationIds.length,
        1
      );
      await expect(page.getByRole("alert")).toContainText("ação");
      await page
        .getByRole("button", { name: new RegExp(blueprint.name) })
        .click();
      await expect(review).toHaveCount(0);
      await page
        .getByRole("button", { name: "Abrir campanha citada", exact: true })
        .click();
      await expect(review).toBeVisible();
      await page.reload();
      await nav("Campanhas").click();
      await page
        .getByRole("button")
        .filter({ hasText: blueprint.name })
        .click();
      await expect(
        page.getByRole("heading", { name: blueprint.name, exact: true })
      ).toBeVisible();
      assert.equal(calls.length, 5);
      await nav("Conexões").click();
      await page
        .getByRole("button", { name: "Adicionar conexão", exact: true })
        .click();
      await page.getByLabel("Serviço", { exact: true }).selectOption("openai");
      await page
        .getByLabel("Nome para identificar a conexão", { exact: true })
        .fill("OpenAI limites");
      await page
        .getByLabel("Chave de API da OpenAI", { exact: true })
        .fill("fixture-only-key");
      await page
        .getByRole("button", { name: "Salvar credenciais", exact: true })
        .click();
      const card = page.getByRole("article").filter({
        has: page.getByRole("heading", {
          name: "OpenAI limites",
          exact: true,
        }),
      });
      await card
        .getByRole("button", { name: "Verificar conexão", exact: true })
        .click();
      await page
        .getByLabel("Modelo para OpenAI limites", { exact: true })
        .selectOption("gpt-4.1-mini");
      await expect(
        page.getByText("Modelo selecionado.", { exact: true })
      ).toBeVisible();
      await nav("Campanhas").click();
      await page
        .getByLabel("Seu pedido", { exact: true })
        .fill("Planeje uma campanha teste.");
      await prepare().click();
      await expect(page.getByRole("alert")).toContainText(
        "cota ou saldo insuficiente"
      );
      await expect(page.getByRole("alert")).toBeInViewport();
      await expect(
        page.getByRole("link", {
          name: "Ver saldo e faturamento da API OpenAI ↗",
          exact: true,
        })
      ).toHaveAttribute(
        "href",
        "https://platform.openai.com/settings/organization/billing/overview"
      );
      assert(
        !(await page.locator("body").innerText()).includes(
          "private-upstream-error"
        )
      );
      assert.equal(openAiCalls, 1);
      openAiCode = "rate_limit_exceeded";
      await prepare().click();
      await expect(page.getByRole("alert")).toContainText("limite temporário");
      assert.equal(openAiCalls, 2);
      await expect(prepare()).toBeDisabled();
      await expect(
        page
          .getByRole("status")
          .filter({ hasText: "Nova tentativa disponível" })
      ).toBeVisible();
      await expect(page.getByLabel("Seu pedido", { exact: true })).toHaveValue(
        "Planeje uma campanha teste."
      );
      await page.clock.install();
      await page.clock.fastForward(32000);
      await expect(prepare()).toBeEnabled();
      assert.equal(openAiCalls, 2);
      openAiCode = "unknown-limit";
      await prepare().click();
      await expect(page.getByRole("alert")).toContainText(
        "sem informar uma causa específica"
      );
      assert.equal(openAiCalls, 3);
      await page.getByText("Limite de uso da IA", { exact: true }).click();
      await page
        .getByLabel("Máximo de solicitações de IA por dia, por usuário", {
          exact: true,
        })
        .fill("2");
      await prepare().click();
      await expect(page.getByRole("alert")).toContainText(
        "limite diário de solicitações"
      );
      await expect(
        page.getByRole("button", { name: "Ver limites do GAIA", exact: true })
      ).toBeVisible();
      assert.equal(openAiCalls, 3);
      await page
        .getByRole("button", { name: "Limites e segurança", exact: true })
        .click();
      await page
        .getByRole("button", {
          name: "Adicionar limite por conta",
          exact: true,
        })
        .click();
      await page.getByLabel("Conta do limite 1", { exact: true }).fill("123");
      await page
        .getByLabel("Limite diário da conta em BRL", { exact: true })
        .fill("25,00");
      const saving = page.waitForResponse(
        r => r.url().endsWith("/policies") && r.request().method() === "PUT"
      );
      await page
        .getByRole("button", { name: "Salvar limites", exact: true })
        .click();
      const saved = await saving;
      assert.equal(saved.status(), 200);
      assert.deepEqual((await saved.json()).accountDailyCaps, [
        {
          provider: "google_ads",
          accountId: "123",
          currency: "BRL",
          dailyCapMinor: "2500",
        },
      ]);
      await page.reload();
      await nav("Campanhas").click();
      await page
        .getByRole("button", { name: "Limites e segurança", exact: true })
        .click();
      await expect(
        page.getByLabel("Conta do limite 1", { exact: true })
      ).toHaveValue("123");
      await expect(
        page.getByLabel("Limite diário da conta em BRL", { exact: true })
      ).toHaveValue("25,00");
    } finally {
      finish?.();
      if (browser) await browser.close();
      if (service) await service.stop();
      await rm(root, {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 100,
      });
    }
  }
);
