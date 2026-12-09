import './accounts-dict';
/**
 * Per-platform connection guides. Every link below was read on the official site on 2026-11-22 and re-verified live on 2026-12-02.
 * `built` says whether this codebase has a working adapter (code only, never run against a live provider).
 */
export interface ProviderGuide {
  id: 'meta' | 'google' | 'tiktok' | 'snapchat' | 'x';
  built: boolean;
  portalLabel: string;
  portalUrl: string;
  docs: { label: string; url: string }[];
  steps: string[];
  needs: string[];
  limits: string[];
}

export const PROVIDER_GUIDES: Record<ProviderGuide['id'], ProviderGuide> = {
  x: {
    id:'x',built:true,portalLabel:'accounts.x_oauth_api_reference',portalUrl:'https://developer.x.com/en/portal/dashboard',
    docs:[
      {label:'accounts.x_oauth2_authorization_code',url:'https://docs.x.com/fundamentals/authentication/oauth-2-0/authorization-code.md'},
      {label:'accounts.ads_analytics_contract',url:'https://docs.x.com/x-ads-api/analytics.md'},
    ],
    steps:['accounts.use_an_ads_api_approved','accounts.register_the_exact_allowed_accounts','accounts.save_x_oauth2_credentials'],
    needs:['accounts.approved_ads_api_application_access','accounts.user_access_to_advertising_accounts'],
    limits:['accounts.only_campaign_delivery_for1_7','accounts.the_official_oauth_reference_states','accounts.null_metrics_and_overlapping_segments']
  },
  tiktok: {
    id: 'tiktok',
    built: true,
    portalLabel: 'accounts.tiktok_api_for_business_portal',
    portalUrl: 'https://business-api.tiktok.com/portal',
    docs: [
      { label: 'accounts.register_as_a_developer', url: 'https://business-api.tiktok.com/portal/docs/register-as-a-developer/v1.3' },
      { label: 'accounts.create_a_developer_app', url: 'https://business-api.tiktok.com/portal/docs/create-a-developer-app/v1.3' },
      { label: 'accounts.advertiser_authorization', url: 'https://business-api.tiktok.com/portal/docs/marketing-api-authorization/v1.3' },
    ],
    steps: [
      'accounts.open_the_portal_sign_in',
      'accounts.after_the_developer_profile_is',
      'accounts.set_the_advertiser_redirect_url',
      'accounts.save_the_app_id_and',
    ],
    needs: ['accounts.a_tiktok_for_business_account', 'accounts.a_company_email_on_a'],
    limits: ['accounts.tiktok_shop_partner_center_is', 'accounts.developer_and_app_approval_is'],
  },
  meta: {
    id: 'meta',
    built: true,
    portalLabel: 'accounts.meta_ads_management_standard_access',
    portalUrl: 'https://developers.facebook.com/docs/features-reference/ads-management-standard-access/',
    docs: [
      { label: 'Ads Management Standard Access', url: 'https://developers.facebook.com/docs/features-reference/ads-management-standard-access/' },
      { label: 'accounts.permissions_reference', url: 'https://developers.facebook.com/docs/permissions/' },
    ],
    steps: [
      'accounts.create_a_meta_developer_app',
      'accounts.link_the_app_to_the',
      'accounts.save_the_app_id_and_2',
    ],
    needs: ['accounts.a_meta_developer_app', 'accounts.a_user_with_access_to'],
    limits: ['accounts.reading_data_that_you_do', 'accounts.your_own_ad_accounts_can'],
  },
  google: {
    id: 'google',
    built: true,
    portalLabel: 'accounts.google_ads_api_quick_start',
    portalUrl: 'https://developers.google.com/google-ads/api/docs/get-started/make-first-call',
    docs: [{ label: 'accounts.quick_start_developer_token_oauth', url: 'https://developers.google.com/google-ads/api/docs/get-started/make-first-call' }],
    steps: [
      'accounts.create_a_google_ads_manager',
      'accounts.create_a_google_cloud_project',
      'accounts.save_the_client_id_secret',
    ],
    needs: ['accounts.a_google_ads_manager_account', 'accounts.a_working_company_website_url'],
    limits: ['accounts.the_developer_token_has_an', 'accounts.when_access_is_through_a'],
  },
  snapchat: {
    id: 'snapchat',
    built: true,
    portalLabel: 'accounts.snap_business_manager_oauth_app',
    portalUrl: 'https://businesshelp.snapchat.com/s/article/api-apply?language=en_GB',
    docs: [
      { label: 'accounts.accessing_the_marketing_api', url: 'https://businesshelp.snapchat.com/s/article/api-apply?language=en_GB' },
      { label: 'accounts.authentication', url: 'https://developers.snap.com/marketing-api/Ads-API/authentication' },
      { label: 'accounts.measurement_stats', url: 'https://developers.snap.com/marketing-api/Ads-API/measurement' },
    ],
    steps: [
      'accounts.in_ads_manager_open_business',
      'accounts.enter_a_name_and_the',
      'accounts.authorization_uses_accounts_snapchat_com',
    ],
    needs: ['accounts.a_snap_business_account_and', 'accounts.an_organization_and_an_ad'],
    limits: ['accounts.reports_are_account_level_daily', 'accounts.purchase_value_exists_only_for', 'accounts.snapchat_reports_swipe_ups_which', 'accounts.spend_is_returned_in_micro'],
  },
};
