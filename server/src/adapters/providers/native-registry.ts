import { ApplicationError } from "../../domain/errors.js";
import { PinterestPublisher } from "./pinterest-publisher.js";
import { MicrosoftPublisher } from "./microsoft-publisher.js";
import { AmazonPublisher } from "./amazon-publisher.js";
import { TikTokPublisher } from "./tiktok-publisher.js";
import { SpotifyPublisher } from "./spotify-publisher.js";
import { LinkedInPublisher } from "./linkedin-publisher.js";
import { SnapchatPublisher } from "./snapchat-publisher.js";
import type { ProviderGateway } from "./gateway.js";
import type { NativePublisher } from "./native-types.js";
export type NativeAction =
  "publish" | "pause" | "resume" | "change_budget" | "sync_metrics";
export class NativeRegistry {
  readonly publishers: NativePublisher[];
  constructor(gateway: ProviderGateway) {
    this.publishers = [
      new PinterestPublisher(gateway),
      new MicrosoftPublisher(gateway),
      new AmazonPublisher(gateway),
      new TikTokPublisher(gateway),
      new SpotifyPublisher(gateway),
      new LinkedInPublisher(gateway),
      new SnapchatPublisher(gateway),
    ];
  }
  catalog() {
    return this.publishers.map(p => ({
      provider: p.provider,
      format: p.format,
      operations: (["pinterest_ads", "microsoft_ads", "amazon_ads"].includes(
        p.provider
      )
        ? ["publish", "pause", "resume", "change_budget", "sync_metrics"]
        : ["microsoft_ads", "amazon_ads"].includes(p.provider)
          ? ["publish", "pause", "resume", "change_budget"]
          : []) as NativeAction[],
      limitation:
        p.provider === "pinterest_ads"
          ? "Formato CONSIDERATION com Pin existente; métricas em UTC sem comprovação de finalização."
          : p.provider === "microsoft_ads"
            ? "Search RSA; relatórios históricos assíncronos em UTC, sujeitos a revisão do provedor."
            : ["amazon_ads"].includes(p.provider)
              ? "Sponsored Products manual; relatório assíncrono de impressões/cliques. Custo e fuso do relatório ainda não confirmados."
              : "Contrato de publicação/recursos ainda incompleto; envio indisponível.",
    }));
  }
  get(provider: string, format: string, action?: NativeAction) {
    const p = this.publishers.find(
      p => p.provider === provider && p.format === format
    );
    if (
      !p ||
      (action &&
        !this.catalog()
          .find(c => c.provider === provider)
          ?.operations.includes(action))
    )
      throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
    return p;
  }
}
