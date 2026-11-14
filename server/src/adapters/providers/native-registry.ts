import { ApplicationError } from "../../domain/errors.js";
import { PinterestPublisher } from "./pinterest-publisher.js";
import { MicrosoftPublisher } from "./microsoft-publisher.js";
import { AmazonPublisher } from "./amazon-publisher.js";
import { TikTokTrafficPublisher } from "./tiktok-traffic-publisher.js";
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
      new TikTokTrafficPublisher(gateway),
      new SpotifyPublisher(gateway),
      new LinkedInPublisher(gateway),
      new SnapchatPublisher(gateway),
    ];
  }
  catalog() {
    return this.publishers.map(p => ({
      provider: p.provider,
      format: p.format,
      operations: [
        "publish",
        "pause",
        "resume",
        "change_budget",
        "sync_metrics",
      ] as NativeAction[],
      limitation:
        p.provider === "pinterest_ads"
          ? "Formato CONSIDERATION com Pin existente; métricas em UTC sem comprovação de finalização."
          : p.provider === "microsoft_ads"
            ? "Search RSA; relatórios históricos assíncronos em UTC, sujeitos a revisão do provedor."
            : ["amazon_ads"].includes(p.provider)
              ? "Sponsored Products manual; relatório assíncrono de impressões, cliques e custo decimal por campanha, na moeda/fuso do perfil; sujeito a revisão."
              : p.provider === "spotify_ads"
                ? "Áudio de até 30s com áudio, imagem e logo READY existentes na conta; relatórios UTC sujeitos a revisão."
                : p.provider === "linkedin_ads"
                  ? "Post público existente da organização; reserva diária de 150% e relatórios UTC sujeitos a revisão."
                  : p.provider === "snapchat_ads"
                    ? "Criativo WEB_VIEW existente com mídia READY da conta; cliques representam swipe-ups; relatório UTC sujeito a revisão."
                    : "Vídeo manual de tráfego com identidade, capa e vídeo existentes; USD/BRL, mínimo diário 50; relatórios no fuso da conta. Smart+ não incluído.",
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
          .find(c => c.provider === provider && c.format === format)
          ?.operations.includes(action))
    )
      throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
    return p;
  }
}
