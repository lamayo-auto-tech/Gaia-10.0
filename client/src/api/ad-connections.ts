import { HELP_URLS } from "../../../shared/external-help.mjs";
export const adConnectionNames = {
  tiktok_ads: "TikTok Ads",
  spotify_ads: "Spotify Ads",
  pinterest_ads: "Pinterest Ads",
  microsoft_ads: "Microsoft Advertising",
  linkedin_ads: "LinkedIn Ads",
  snapchat_ads: "Snapchat Ads",
  amazon_ads: "Amazon Ads",
} as const;
export type AdConnectionProvider = keyof typeof adConnectionNames;
export function isAdConnection(value: string): value is AdConnectionProvider {
  return Object.hasOwn(adConnectionNames, value);
}
export const adConnectionHelp = {
  tiktok_ads: {
    url: HELP_URLS.tiktok_ads,
    text: "Use o token autorizado para sua conta de anúncios no TikTok for Business e o ID do anunciante que deseja conectar.",
    account: "ID do anunciante TikTok",
  },
  spotify_ads: {
    url: HELP_URLS.spotify_ads,
    text: "Use um token OAuth com acesso à Ads API e o ID da conta de anúncios Spotify. O aplicativo autorizado precisa de acesso à sua conta no Ads Manager.",
    account: "ID da conta Spotify Ads",
  },
  pinterest_ads: {
    url: HELP_URLS.pinterest_ads,
    text: "Use um token autorizado com a permissão ads:read para consultar as contas Pinterest Ads disponíveis para seu usuário.",
  },
  microsoft_ads: {
    url: HELP_URLS.microsoft_ads,
    text: "Use um token OAuth autorizado para Microsoft Advertising e seu token de desenvolvedor. O acesso às contas segue as permissões do usuário autenticado.",
  },
  linkedin_ads: {
    url: HELP_URLS.linkedin_ads,
    text: "Use um token autorizado com r_ads ou rw_ads e acesso à conta de anúncios. O aplicativo precisa estar habilitado para a API de Marketing do LinkedIn.",
  },
  snapchat_ads: {
    url: HELP_URLS.snapchat_ads,
    text: "Use um token OAuth com acesso ao Snapchat Marketing API e o ID da conta de anúncios que deseja consultar.",
    account: "ID da conta Snapchat Ads",
  },
  amazon_ads: {
    url: HELP_URLS.amazon_ads,
    text: "Use o token Login with Amazon autorizado para a API de publicidade, o ID do seu aplicativo e a região das contas Amazon Ads.",
  },
} as const;
