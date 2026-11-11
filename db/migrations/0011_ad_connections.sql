-- Add user-configured advertising connections without changing financial execution.
ALTER TABLE gaia_business.integrations DROP CONSTRAINT integrations_provider_check;
ALTER TABLE gaia_business.integrations ADD CONSTRAINT integrations_provider_check CHECK(provider IN ('meta','google_ads','gemini','openai','anthropic','whatsapp','smtp','tiktok_ads','spotify_ads','pinterest_ads','microsoft_ads','linkedin_ads','snapchat_ads','amazon_ads'));
