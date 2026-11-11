export function reconstructionBlueprint() {
  const day = new Date().toISOString().slice(0, 10);
  return {
    name: "Exposure fixture",
    goal: "traffic",
    currency: "BRL",
    startsOn: day,
    endsOn: day,
    landingUrl: "https://example.com/",
    summary: "Isolated fixture",
    specialCategory: "NONE",
    platforms: [
      {
        provider: "google_ads",
        dailyBudgetMinor: "7000",
        groups: [
          {
            name: "Search",
            audience: "Adults",
            audienceMode: "broad",
            ageMin: 18,
            ageMax: 65,
            countryCodes: ["BR"],
            locationQueries: [],
            maxCpcMinor: "100",
            keywords: [{ text: "produto", match: "EXACT" }],
            negativeKeywords: [],
            ads: [
              {
                name: "Ad",
                headlines: [
                  "Produtos disponíveis",
                  "Confira os detalhes",
                  "Visite nosso site",
                ],
                descriptions: [
                  "Confira detalhes no site.",
                  "Conheça as opções disponíveis.",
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
}
