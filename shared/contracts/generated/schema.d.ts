// Generated from shared/contracts/openapi.yaml. Do not edit.
export interface paths {
    "/api/v1/health/live": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["getLive"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/health/ready": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["getReady"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/bootstrap": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_auth_bootstrap"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/register": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post_auth_register"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/login": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post_auth_login"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/session": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_auth_session"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/refresh": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post_auth_refresh"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/logout": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post_auth_logout"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/sessions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_auth_sessions"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/sessions/{sessionId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["delete_auth_sessions_sessionId"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/recovery/key": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post_auth_recovery_key"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/recovery/reset": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post_auth_recovery_reset"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/password": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post_auth_password"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_workspaces"];
        put?: never;
        post: operations["post_workspaces"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/members": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_workspaces_workspaceId_members"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/invitations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post_workspaces_workspaceId_invitations"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/invitations/accept": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post_invitations_accept"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/members/{userId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["delete_workspaces_workspaceId_members_userId"];
        options?: never;
        head?: never;
        patch: operations["patch_workspaces_workspaceId_members_userId"];
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/integrations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_workspaces_workspaceId_integrations"];
        put?: never;
        post: operations["post_workspaces_workspaceId_integrations"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/integrations/{integrationId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put: operations["put_workspaces_workspaceId_integrations_integrationId"];
        post?: never;
        delete: operations["delete_workspaces_workspaceId_integrations_integrationId"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/audit": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_workspaces_workspaceId_audit"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/campaigns": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["getCampaignList19"];
        put?: never;
        post: operations["postCampaign20"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/campaigns/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put: operations["putCampaign20"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/campaigns/{id}/archive": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["postCampaign21"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/integrations/{id}/verify": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["postIntegration22"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/integrations/{id}/model": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["postIntegration23"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/assistant": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["postAssistantResponse24"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/command": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post__command"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/plans": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get__plans"];
        put?: never;
        post: operations["post__plans"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/plans/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get__plans_id"];
        put: operations["put__plans_id"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/plans/{id}/review": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post__plans_id_review"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/plans/{id}/publish": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post__plans_id_publish"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/plans/{id}/action-review": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post__plans_id_action-review"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/plans/{id}/actions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post__plans_id_actions"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/plans/{id}/remote": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get__plans_id_remote"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/jobs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get__jobs"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/jobs/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get__jobs_id"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/media": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get__media"];
        put?: never;
        post: operations["post__media"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/integrations/{id}/resources": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post__integrations_id_resources"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/policies": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get__policies"];
        put: operations["put__policies"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/policies/global-switch": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post__policies_global-switch"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/plans/{id}/metrics": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get__plans_id_metrics"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/decisions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get__decisions"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/plans/{id}/decisions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post__plans_id_decisions"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/decisions/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post__decisions_id"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/media/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get__media_id"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/contacts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_workspaces_workspaceId_contacts"];
        put?: never;
        post: operations["post_workspaces_workspaceId_contacts"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/contacts/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put: operations["put_workspaces_workspaceId_contacts_id_"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/integrations/{id}/templates": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post_workspaces_workspaceId_integrations_id_templates"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/notifications/review": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post_workspaces_workspaceId_notifications_review"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/notifications": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_workspaces_workspaceId_notifications"];
        put?: never;
        post: operations["post_workspaces_workspaceId_notifications"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/plans/{id}/archive": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post_workspaces_workspaceId_plans_id_archive"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/plans/{id}/duplicate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post_workspaces_workspaceId_plans_id_duplicate"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/plans/{id}/refresh": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post_workspaces_workspaceId_plans_id_refresh"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/recovery/authorize": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post_workspaces_workspaceId_recovery_authorize"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/recovery/automatic": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_workspaces_workspaceId_recovery_automatic"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/recovery/automatic/{id}/restore": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post_workspaces_workspaceId_recovery_automatic_id_restore"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/recovery/export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post_workspaces_workspaceId_recovery_export"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/recovery/restore": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post_workspaces_workspaceId_recovery_restore"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/integrations/{id}/transcribe": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post_workspaces_workspaceId_integrations_id_transcribe"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/plans/{id}/metrics.csv": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_workspaces_workspaceId_plans_id_metrics_csv"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/webhooks/whatsapp/{workspaceId}/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_webhooks_whatsapp_workspaceId_id_"];
        put?: never;
        post: operations["post_webhooks_whatsapp_workspaceId_id_"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/plans/{id}/comparison": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_plan_metrics_comparison"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/ad-platforms": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_AdPlatformList"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/plans/{id}/destinations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_CampaignDestinationList"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/jobs/{id}/cancel": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["cancel_job_before_send"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/dashboard": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_DashboardSnapshot"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/ad-inventory": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_InventorySnapshot"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/ad-inventory/sync": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post_InventorySync"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/ad-inventory/jobs/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_InventoryJob"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/campaign-operations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_OperationList_campaign-operations"];
        put?: never;
        post: operations["post_UnifiedOperation_campaign-operations"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/campaign-operations/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_UnifiedOperation_campaign-operations_id"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/campaign-operations/review": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post_OperationReview_campaign-operations_review"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/campaign-operations/{id}/cancel": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post_UnifiedOperation_campaign-operations_id_cancel"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/campaign-operations/plans": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_OperationPlanList_campaign_operation_plans"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/native-campaigns": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_NativeCampaignList__api_v1_workspaces_workspaceId_native-campaigns"];
        put?: never;
        post: operations["post_NativeDestination__api_v1_workspaces_workspaceId_native-campaigns"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/native-campaigns/{id}/review": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post_NativeReview__api_v1_workspaces_workspaceId_native-campaigns_id_review"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/native-campaigns/{id}/jobs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post_NativeJob__api_v1_workspaces_workspaceId_native-campaigns_id_jobs"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/native-campaigns/jobs/{id}/cancel": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post_NativeJob__api_v1_workspaces_workspaceId_native-campaigns_jobs_id_cancel"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/workspaces/{workspaceId}/native-campaigns/resources": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["discoverNativeResources"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/billing": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["billing_get_snapshot"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/billing/checkout": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["billing_post__checkout"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/billing/portal": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["billing_post__portal"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/billing/sync": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["billing_post__sync"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/billing/invoices": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["billing_get__invoices"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/billing/profile": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["billing_get__profile"];
        put: operations["billing_put__profile"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/webhooks/stripe": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["stripe_webhook"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/live-voice": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["start_live_voice"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/workspaces/{workspaceId}/live-voice/{id}/end": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["end_live_voice"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        Live: {
            /** @constant */
            status: "live";
            /** @constant */
            service: "gaia-api";
            /** @enum {string} */
            milestone: "M0" | "M1";
            /** @constant */
            version: "1.4.0";
        };
        Ready: {
            /** @constant */
            status: "ready";
            /** @enum {string} */
            schema_version: "0001" | "0005" | "0006" | "0007" | "0008" | "0009" | "0010" | "0011" | "0012" | "0013" | "0014" | "0015" | "0016" | "0017" | "0018";
            /** @constant */
            database: "connected";
            queue_schema_version: number;
        };
        Problem: {
            /** Format: uri */
            type: string;
            title: string;
            /** @enum {integer} */
            status: 400 | 401 | 402 | 403 | 404 | 405 | 409 | 412 | 413 | 422 | 423 | 429 | 500 | 502 | 503 | 504;
            /** @enum {string} */
            code: "INVALID_JSON" | "BODY_TOO_LARGE" | "NOT_FOUND" | "METHOD_NOT_ALLOWED" | "INTERNAL_ERROR" | "DEPENDENCY_UNAVAILABLE" | "INVALID_INPUT" | "UNAUTHENTICATED" | "SESSION_EXPIRED" | "LOGIN_INVALID" | "CSRF_INVALID" | "PERMISSION_MISSING" | "BOOTSTRAP_REQUIRED" | "REGISTRATION_CLOSED" | "INVITATION_INVALID" | "LAST_OWNER_REQUIRED" | "SELF_ROLE_CHANGE" | "WORKSPACE_LIMIT" | "CONFLICT" | "IDEMPOTENCY_CONFLICT" | "RATE_LIMITED" | "INTEGRATION_NOT_CONFIGURED" | "PROVIDER_UNAVAILABLE" | "PROVIDER_CREDENTIAL_INVALID" | "PROVIDER_PERMISSION_MISSING" | "CAPABILITY_NOT_SUPPORTED" | "POLICY_BLOCKED" | "APPROVAL_EXPIRED" | "AI_OUTPUT_INVALID" | "REMOTE_OUTCOME_UNKNOWN" | "RESOURCE_NOT_VERIFIED" | "MEDIA_INVALID" | "QUEUE_FULL" | "ACTION_NOT_ALLOWED" | "PROVIDER_REJECTED" | "RESTART_REQUIRED" | "BACKUP_INVALID" | "AI_WORKSPACE_DAILY_LIMIT" | "AI_USER_DAILY_LIMIT" | "PROVIDER_QUOTA_EXCEEDED" | "PROVIDER_RATE_LIMITED" | "PROVIDER_USAGE_LIMIT" | "JOB_ALREADY_STARTED" | "ACCOUNT_LIMIT_REQUIRED" | "DESTINATION_SELECTION_REQUIRED" | "BILLING_NOT_CONFIGURED" | "BILLING_ACCESS_REQUIRED" | "BILLING_SYNC_PENDING" | "BILLING_PROVIDER_UNAVAILABLE" | "BILLING_RECONCILIATION_REQUIRED" | "BILLING_WEBHOOK_INVALID" | "BILLING_PRICE_UNAVAILABLE" | "BILLING_SUBSCRIPTION_EXISTS";
            instance: string;
            /** Format: uuid */
            request_id: string;
            field_errors?: {
                [key: string]: string;
            };
        };
        User: {
            /** Format: uuid */
            id: string;
            name: string;
            /** Format: email */
            email: string;
            /** Format: date-time */
            createdAt: string;
        };
        AuthBootstrap: {
            registrationOpen: boolean;
            csrfToken: string;
            /** @enum {string} */
            deployment?: "web";
            setupTokenRequired?: boolean;
        };
        RegisterRequest: {
            name: string;
            /** Format: email */
            email: string;
            password: string;
            workspaceName?: string;
            invitationCode?: string;
        } & ({
            workspaceName: string;
        } | {
            invitationCode: string;
        });
        RegisterResult: {
            user: components["schemas"]["User"];
            /** Format: uuid */
            workspaceId: string;
        };
        LoginRequest: {
            /** Format: email */
            email: string;
            password: string;
        };
        SessionProof: {
            csrfToken: string;
            user: components["schemas"]["User"];
            /** Format: uuid */
            sessionId: string;
        };
        Session: {
            user: components["schemas"]["User"];
            accessToken: string;
            /** Format: date-time */
            accessExpiresAt: string;
            csrfToken: string;
            /** Format: uuid */
            sessionId: string;
        };
        SessionList: {
            items: {
                /** Format: uuid */
                id: string;
                /** Format: date-time */
                createdAt: string;
                /** Format: date-time */
                lastUsedAt: string;
                /** Format: date-time */
                expiresAt: string;
                current: boolean;
            }[];
        };
        SessionRevoked: {
            /** @constant */
            revoked: true;
            current: boolean;
        };
        PasswordRecoveryKeyRequest: {
            currentPassword: string;
        };
        PasswordRecoveryKeyResult: {
            recoveryCode: string;
            /** Format: date-time */
            expiresAt: string;
        };
        PasswordRecoveryResetRequest: {
            /** Format: email */
            email: string;
            recoveryCode: string;
            newPassword: string;
        };
        PasswordRecoveryResetResult: {
            /** @constant */
            reset: true;
        };
        PasswordChangeRequest: {
            currentPassword: string;
            newPassword: string;
        };
        Workspace: {
            /** Format: uuid */
            id: string;
            name: string;
            /** @enum {string} */
            role: "owner" | "admin" | "analyst";
            version: number;
            /** Format: date-time */
            createdAt: string;
        };
        WorkspaceList: {
            items: components["schemas"]["Workspace"][];
        };
        WorkspaceCreate: {
            name: string;
        };
        Member: {
            /** Format: uuid */
            userId: string;
            name: string;
            /** Format: email */
            email: string;
            /** @enum {string} */
            role: "owner" | "admin" | "analyst";
            /** Format: date-time */
            createdAt: string;
        };
        MemberList: {
            items: components["schemas"]["Member"][];
        };
        InviteCreate: {
            /** Format: email */
            email: string;
            /** @enum {string} */
            role: "owner" | "admin" | "analyst";
        };
        Invitation: {
            /** Format: uuid */
            id: string;
            /** Format: email */
            email: string;
            /** @enum {string} */
            role: "owner" | "admin" | "analyst";
            /** Format: date-time */
            expiresAt: string;
            inviteCode: string;
        };
        InvitationAccept: {
            inviteCode: string;
        };
        InvitationAccepted: {
            /** Format: uuid */
            workspaceId: string;
        };
        MemberChange: {
            /** @enum {string} */
            role: "owner" | "admin" | "analyst";
        };
        MemberChanged: {
            /** Format: uuid */
            userId: string;
            role: ("owner" | "admin" | "analyst") | null;
        };
        Integration: {
            /** Format: uuid */
            id: string;
            /** @enum {string} */
            provider: "meta" | "google_ads" | "gemini" | "whatsapp" | "openai" | "anthropic" | "tiktok_ads" | "spotify_ads" | "pinterest_ads" | "microsoft_ads" | "linkedin_ads" | "snapchat_ads" | "amazon_ads";
            label: string;
            /** @enum {string} */
            status: "not_verified" | "disconnected" | "connected" | "attention" | "error";
            version: number;
            configured: boolean;
            credentialVersion: number | null;
            settings: {
                clientId?: string;
                loginCustomerId?: string;
                model?: string;
                models?: string[];
                hasMore?: boolean;
                phoneNumberId?: string;
                businessAccountId?: string;
                accountId?: string;
                region?: string;
            };
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            accounts: components["schemas"]["RemoteAccount"][];
            checkedAt: string | null;
            checkCode: string | null;
        };
        IntegrationList: {
            items: components["schemas"]["Integration"][];
        };
        MetaConnection: {
            /** @constant */
            provider: "meta";
            label: string;
            accessToken: string;
        };
        MetaConnectionUpdate: {
            /** @constant */
            provider: "meta";
            label: string;
            accessToken: string;
            version: number;
        };
        GoogleAdsConnection: {
            /** @constant */
            provider: "google_ads";
            label: string;
            clientId: string;
            clientSecret: string;
            refreshToken: string;
            developerToken: string;
            loginCustomerId?: string;
        };
        GoogleAdsConnectionUpdate: {
            /** @constant */
            provider: "google_ads";
            label: string;
            clientId: string;
            clientSecret: string;
            refreshToken: string;
            developerToken: string;
            loginCustomerId?: string;
            version: number;
        };
        GeminiConnection: {
            /** @constant */
            provider: "gemini";
            label: string;
            apiKey: string;
            model?: string;
        };
        GeminiConnectionUpdate: {
            /** @constant */
            provider: "gemini";
            label: string;
            apiKey: string;
            model?: string;
            version: number;
        };
        ConnectionCreate: components["schemas"]["MetaConnection"] | components["schemas"]["GoogleAdsConnection"] | components["schemas"]["GeminiConnection"] | components["schemas"]["WhatsAppConnection"] | components["schemas"]["OpenAiConnection"] | components["schemas"]["AnthropicConnection"] | components["schemas"]["TiktokAdsConnection"] | components["schemas"]["SpotifyAdsConnection"] | components["schemas"]["PinterestAdsConnection"] | components["schemas"]["MicrosoftAdsConnection"] | components["schemas"]["LinkedinAdsConnection"] | components["schemas"]["SnapchatAdsConnection"] | components["schemas"]["AmazonAdsConnection"];
        ConnectionUpdate: components["schemas"]["MetaConnectionUpdate"] | components["schemas"]["GoogleAdsConnectionUpdate"] | components["schemas"]["GeminiConnectionUpdate"] | components["schemas"]["WhatsAppConnectionUpdate"] | components["schemas"]["OpenAiConnectionUpdate"] | components["schemas"]["AnthropicConnectionUpdate"] | components["schemas"]["TiktokAdsConnectionUpdate"] | components["schemas"]["SpotifyAdsConnectionUpdate"] | components["schemas"]["PinterestAdsConnectionUpdate"] | components["schemas"]["MicrosoftAdsConnectionUpdate"] | components["schemas"]["LinkedinAdsConnectionUpdate"] | components["schemas"]["SnapchatAdsConnectionUpdate"] | components["schemas"]["AmazonAdsConnectionUpdate"];
        VersionRequest: {
            version: number;
        };
        Empty: Record<string, never>;
        AuditEvent: {
            /** Format: uuid */
            workspaceId: string;
            sequence: string;
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            actorId: string;
            action: string;
            targetId: string | null;
            metadata: {
                [key: string]: string | number | boolean | null;
            };
            /** Format: date-time */
            createdAt: string;
            previousHash: string;
            integrityVerified: boolean;
        };
        AuditList: {
            items: components["schemas"]["AuditEvent"][];
            nextCursor: string | null;
        };
        CampaignInput: {
            name: string;
            /** @enum {string} */
            objective: "awareness" | "traffic" | "leads" | "sales";
            /** @enum {string} */
            channel: "undecided" | "meta" | "google_ads";
            budgetMinor: string;
            /** @enum {string} */
            currency: "BRL" | "USD" | "EUR";
            audience: string;
            notes: string;
            startsOn: string | null;
            endsOn: string | null;
        };
        CampaignUpdate: {
            name: string;
            /** @enum {string} */
            objective: "awareness" | "traffic" | "leads" | "sales";
            /** @enum {string} */
            channel: "undecided" | "meta" | "google_ads";
            budgetMinor: string;
            /** @enum {string} */
            currency: "BRL" | "USD" | "EUR";
            audience: string;
            notes: string;
            startsOn: string | null;
            endsOn: string | null;
            version: number;
        };
        Campaign: {
            name: string;
            /** @enum {string} */
            objective: "awareness" | "traffic" | "leads" | "sales";
            /** @enum {string} */
            channel: "undecided" | "meta" | "google_ads";
            budgetMinor: string;
            /** @enum {string} */
            currency: "BRL" | "USD" | "EUR";
            audience: string;
            notes: string;
            startsOn: string | null;
            endsOn: string | null;
            /** Format: uuid */
            id: string;
            /** @enum {string} */
            status: "draft" | "archived";
            version: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
        };
        CampaignList: {
            items: components["schemas"]["Campaign"][];
            nextCursor: string | null;
        };
        RemoteAccount: {
            id: string;
            name: string;
            currency: string | null;
            timeZone: string | null;
        };
        ModelSelection: {
            model: string;
            version: number;
        };
        AssistantRequest: {
            /** Format: uuid */
            integrationId: string;
            message: string;
            maxRequests: number;
            /** @enum {string} */
            language?: "pt-BR" | "en" | "es";
        };
        AssistantResponse: {
            answer: string;
            model: string;
            usage: {
                inputTokens: number | null;
                outputTokens: number | null;
            };
            /** @constant */
            actionsExecuted: false;
        };
        Keyword: {
            text: string;
            /** @enum {string} */
            match: "EXACT" | "PHRASE" | "BROAD";
        };
        BlueprintAd: {
            name: string;
            headlines: string[];
            descriptions: string[];
            primaryText: string;
            /** @enum {string} */
            callToAction: "LEARN_MORE" | "SHOP_NOW" | "SIGN_UP" | "GET_OFFER";
            imageAssetId: string | null;
        };
        BlueprintGroup: {
            name: string;
            audience: string;
            ageMin: number;
            ageMax: number;
            countryCodes: string[];
            locationQueries: string[];
            maxCpcMinor: string;
            keywords: components["schemas"]["Keyword"][];
            negativeKeywords: string[];
            ads: components["schemas"]["BlueprintAd"][];
            /** @enum {string} */
            audienceMode: "broad" | "custom";
        };
        BlueprintPlatform: {
            /** @enum {string} */
            provider: "meta" | "google_ads";
            dailyBudgetMinor: string;
            groups: components["schemas"]["BlueprintGroup"][];
        };
        CampaignBlueprint: {
            name: string;
            /** @enum {string} */
            goal: "awareness" | "traffic" | "leads" | "sales";
            /** @enum {string} */
            currency: "BRL" | "USD" | "EUR";
            /** Format: date */
            startsOn: string;
            /** Format: date */
            endsOn: string;
            landingUrl: string;
            summary: string;
            /** @enum {string} */
            specialCategory: "NONE" | "SPECIAL";
            platforms: components["schemas"]["BlueprintPlatform"][];
        };
        CommandIntent: {
            /** @enum {string} */
            intent: "create_campaign" | "control_campaign" | "report" | "clarify" | "help";
            reply: string;
            questions: string[];
            blueprint: components["schemas"]["CampaignBlueprint"] | null;
            campaignId: string | null;
            action: ("pause" | "resume" | "change_budget" | "sync_metrics") | null;
            dailyBudgetMinor: string | null;
            from: string | null;
            to: string | null;
            reason: string;
        };
        CommandRequest: {
            /** Format: uuid */
            integrationId: string;
            message: string;
            maxRequests: number;
        };
        CommandResult: {
            /** Format: uuid */
            id: string;
            intent: components["schemas"]["CommandIntent"];
            campaignId: string | null;
            planId: string | null;
            /** Format: date-time */
            createdAt: string;
            applied: boolean;
            report: components["schemas"]["CommandReportSummary"] | null;
        };
        Plan: {
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            campaignId: string;
            blueprint: components["schemas"]["CampaignBlueprint"];
            version: number;
            /** @enum {string} */
            state: "draft" | "review" | "publishing" | "paused" | "active" | "completed" | "failed" | "attention" | "archived";
            /** @enum {string} */
            origin: "manual" | "gemini" | "openai" | "anthropic";
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
        };
        PlanList: {
            items: components["schemas"]["Plan"][];
        };
        PlanSave: {
            blueprint: components["schemas"]["CampaignBlueprint"];
            version: number;
        };
        PlanCreate: {
            blueprint: components["schemas"]["CampaignBlueprint"];
        };
        MediaAsset: {
            /** Format: uuid */
            id: string;
            name: string;
            /** @enum {string} */
            contentType: "image/png" | "image/jpeg";
            bytes: number;
            width: number;
            height: number;
            sha256: string;
            /** Format: date-time */
            createdAt: string;
        };
        MediaList: {
            items: components["schemas"]["MediaAsset"][];
        };
        PlatformResource: {
            id: string;
            label: string;
            /** @enum {string} */
            kind: "account" | "page" | "pixel" | "location" | "audience";
            countryCode: string | null;
            resourceType: string | null;
            currency: string | null;
            timeZone: string | null;
            usable: boolean;
        };
        ResourceQuery: {
            accountId: string;
            /** @enum {string} */
            kind: "account" | "page" | "pixel" | "location" | "audience";
            query: string;
            countryCode: string;
        };
        ResourceList: {
            items: components["schemas"]["PlatformResource"][];
            /** Format: date-time */
            checkedAt: string;
            hasMore: boolean;
        };
        GroupBinding: {
            groupIndex: number;
            locationIds: string[];
            customAudienceIds: string[];
        };
        DeliveryTarget: {
            /** @enum {string} */
            provider: "meta" | "google_ads";
            /** Format: uuid */
            integrationId: string;
            accountId: string;
            pageId: string | null;
            pixelId: string | null;
            groups: components["schemas"]["GroupBinding"][];
        };
        TargetsRequest: {
            version: number;
            targets: components["schemas"]["DeliveryTarget"][];
        };
        ValidationIssue: {
            code: string;
            message: string;
            field: string | null;
        };
        PublicationReview: {
            ready: boolean;
            issues: components["schemas"]["ValidationIssue"][];
            warnings: string[];
            approvalId: string | null;
            confirmation: string | null;
            expiresAt: string | null;
            hash: string;
            totalDailyBudgetMinor: string;
            /** @enum {string} */
            currency: "BRL" | "USD" | "EUR";
        };
        ApproveRequest: {
            /** Format: uuid */
            approvalId: string;
            confirmation: string;
            version: number;
        };
        ActionRequest: {
            /** @enum {string} */
            action: "pause" | "resume" | "change_budget" | "sync_metrics";
            dailyBudgetMinor: string | null;
            version: number;
            from: string | null;
            to: string | null;
            destinationIds?: string[];
        };
        ActionReview: {
            /** Format: uuid */
            approvalId: string;
            confirmation: string;
            /** Format: date-time */
            expiresAt: string;
            /** @enum {string} */
            action: "pause" | "resume" | "change_budget" | "sync_metrics";
            summary: string;
        };
        JobStep: {
            key: string;
            label: string;
            /** @enum {string} */
            state: "pending" | "sending" | "complete" | "failed" | "uncertain";
            externalId: string | null;
            code: string | null;
            /** Format: date-time */
            updatedAt: string;
        };
        MarketingJob: {
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            campaignId: string;
            /** Format: uuid */
            planId: string;
            /** @enum {string} */
            operation: "publish" | "pause" | "resume" | "change_budget" | "sync_metrics" | "decision";
            /** @enum {string} */
            state: "queued" | "running" | "complete" | "failed" | "uncertain" | "cancelled";
            code: string | null;
            attempts: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            steps: components["schemas"]["JobStep"][];
        };
        JobList: {
            items: components["schemas"]["MarketingJob"][];
        };
        RemoteCampaign: {
            /** @enum {string} */
            provider: "meta" | "google_ads";
            /** Format: uuid */
            integrationId: string;
            accountId: string;
            externalId: string;
            /** @enum {string} */
            state: "paused" | "active" | "completed" | "unknown";
            dailyBudgetMinor: string;
            /** @enum {string} */
            currency: "BRL" | "USD" | "EUR";
            lastCheckedAt: string | null;
        };
        RemoteCampaignList: {
            items: components["schemas"]["RemoteCampaign"][];
        };
        PolicySettings: {
            version: number;
            killSwitch: boolean;
            globalKillSwitch: boolean;
            canManageGlobal: boolean;
            /** @enum {string} */
            autonomy: "L0" | "L1" | "L2";
            workspaceDailyCapMinor: string;
            campaignDailyCapMinor: string;
            /** @enum {string} */
            currency: "BRL" | "USD" | "EUR";
            maxBudgetChangePercent: number;
            cooldownHours: number;
            minimumImpressions: number;
            minimumClicks: number;
            aiDailyLimit: number;
            automaticActions: ("pause" | "resume" | "change_budget")[];
            syncIntervalMinutes: number;
            timeZone: string;
            automaticAiIntegrationId: string | null;
            metricsSyncEnabled: boolean;
            accountDailyCaps?: components["schemas"]["AccountDailyCap"][];
        };
        PolicyUpdate: {
            version: number;
            killSwitch: boolean;
            /** @enum {string} */
            autonomy: "L0" | "L1" | "L2";
            workspaceDailyCapMinor: string;
            campaignDailyCapMinor: string;
            /** @enum {string} */
            currency: "BRL" | "USD" | "EUR";
            maxBudgetChangePercent: number;
            cooldownHours: number;
            minimumImpressions: number;
            minimumClicks: number;
            aiDailyLimit: number;
            automaticActions: ("pause" | "resume" | "change_budget")[];
            syncIntervalMinutes: number;
            timeZone: string;
            automaticAiIntegrationId: string | null;
            metricsSyncEnabled: boolean;
            accountDailyCaps?: components["schemas"]["AccountDailyCap"][];
        };
        GlobalSwitchUpdate: {
            enabled: boolean;
            password: string;
        };
        MetricDay: {
            /** Format: date */
            date: string;
            /** @enum {string} */
            provider: "meta" | "google_ads";
            impressions: string;
            clicks: string;
            costMicros: string;
            conversions: string | null;
            revenueMicros: string | null;
            reach: string | null;
            frequency: string | null;
            /** Format: date-time */
            collectedAt: string;
        };
        MetricsReport: {
            campaignId: string | null;
            /** @enum {string} */
            currency: "BRL" | "USD" | "EUR";
            /** Format: date */
            from: string;
            /** Format: date */
            to: string;
            days: components["schemas"]["MetricDay"][];
            totalImpressions: string;
            totalClicks: string;
            totalCostMicros: string;
            totalConversions: string | null;
            totalRevenueMicros: string | null;
            ctr: number | null;
            cpcMicros: string | null;
            cpaMicros: string | null;
            roas: number | null;
            lastCollectedAt: string | null;
            complete: boolean;
            /** @enum {string} */
            conversionComparability?: "unknown" | "not_comparable";
            providerFilter?: ("meta" | "google_ads") | null;
        };
        Decision: {
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            campaignId: string;
            /** @enum {string} */
            action: "pause" | "resume" | "change_budget" | "no_action";
            dailyBudgetMinor: string | null;
            reason: string;
            confidence: number;
            /** @enum {string} */
            state: "proposed" | "blocked" | "approved" | "rejected" | "executed" | "expired";
            policyReasons: string[];
            model: string;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            expiresAt: string;
            jobId: string | null;
            version: number;
        };
        DecisionList: {
            items: components["schemas"]["Decision"][];
        };
        DecisionOutput: {
            /** @enum {string} */
            action: "pause" | "resume" | "change_budget" | "no_action";
            dailyBudgetMinor: string | null;
            reason: string;
            confidence: number;
        };
        DecisionRequest: {
            /** Format: uuid */
            integrationId: string;
            version: number;
        };
        DecisionApproval: {
            version: number;
            approve: boolean;
        };
        RecoveryAuthorize: {
            password: string;
            /** @enum {string} */
            operation: "export" | "restore";
        };
        RecoveryGrant: {
            grant: string;
            /** Format: date-time */
            expiresAt: string;
        };
        RecoveryExport: {
            grant: string;
            passphrase: string;
        };
        RecoveryResult: {
            /** @constant */
            restored: true;
            /** @constant */
            restartRequired: true;
        };
        VoiceTranscript: {
            text: string;
        };
        WhatsAppConnection: {
            /** @constant */
            provider: "whatsapp";
            label: string;
            accessToken: string;
            phoneNumberId: string;
            businessAccountId: string;
            appSecret: string;
            webhookVerifyToken: string;
        };
        WhatsAppConnectionUpdate: {
            /** @constant */
            provider: "whatsapp";
            label: string;
            accessToken: string;
            phoneNumberId: string;
            businessAccountId: string;
            appSecret: string;
            webhookVerifyToken: string;
            version: number;
        };
        ContactInput: {
            name: string;
            phone: string;
            optIn: boolean;
            consentSource: string;
            allowApprovals: boolean;
            password: string;
        };
        ContactUpdate: {
            name: string;
            phone: string;
            optIn: boolean;
            consentSource: string;
            allowApprovals: boolean;
            password: string;
            version: number;
        };
        Contact: {
            name: string;
            phone: string;
            optIn: boolean;
            consentSource: string;
            allowApprovals: boolean;
            /** Format: uuid */
            id: string;
            version: number;
            /** Format: date-time */
            consentAt: string;
            /** Format: date-time */
            createdAt: string;
        };
        ContactList: {
            items: components["schemas"]["Contact"][];
        };
        MessageTemplate: {
            id: string;
            name: string;
            language: string;
            body: string;
            parameterCount: number;
        };
        MessageTemplateList: {
            items: components["schemas"]["MessageTemplate"][];
            hasMore: boolean;
        };
        MessageReviewRequest: {
            /** Format: uuid */
            integrationId: string;
            /** Format: uuid */
            contactId: string;
            templateId: string;
            parameters: string[];
            decisionId: string | null;
            approvalParameterIndex: number | null;
        };
        MessageReview: {
            /** Format: uuid */
            approvalId: string;
            confirmation: string;
            /** Format: date-time */
            expiresAt: string;
            recipient: string;
            body: string;
            approvalCodeIncluded: boolean;
        };
        MessageApprove: {
            /** Format: uuid */
            approvalId: string;
            confirmation: string;
        };
        Notification: {
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            contactId: string;
            /** Format: uuid */
            integrationId: string;
            /** @enum {string} */
            state: "queued" | "sending" | "accepted" | "sent" | "delivered" | "read" | "failed" | "uncertain" | "cancelled";
            code: string | null;
            externalId: string | null;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
        };
        NotificationList: {
            items: components["schemas"]["Notification"][];
        };
        AutomaticBackupList: {
            items: {
                id: string;
                /** Format: date-time */
                createdAt: string;
                bytes: number;
                /** @constant */
                restoreVerified: true;
            }[];
        };
        AutomaticRestore: {
            grant: string;
        };
        PlanDuplicate: {
            name: string;
        };
        CommandReportSummary: {
            campaignId: string | null;
            /** @enum {string} */
            currency: "BRL" | "USD" | "EUR";
            /** Format: date */
            from: string;
            /** Format: date */
            to: string;
            totalImpressions: string;
            totalClicks: string;
            totalCostMicros: string;
            totalConversions: string | null;
            totalRevenueMicros: string | null;
            ctr: number | null;
            cpcMicros: string | null;
            cpaMicros: string | null;
            roas: number | null;
            lastCollectedAt: string | null;
            complete: boolean;
            /** @enum {string} */
            conversionComparability?: "unknown" | "not_comparable";
            providerFilter?: ("meta" | "google_ads") | null;
        };
        WebhookReceived: {
            /** @constant */
            received: true;
        };
        MetricsComparison: {
            current: components["schemas"]["MetricsReport"];
            previous: components["schemas"]["MetricsReport"];
            costPercent: number | null;
            clicksPercent: number | null;
            ctrPoints: number | null;
            observations: string[];
            complete: boolean;
        };
        OpenAiConnection: {
            /** @constant */
            provider: "openai";
            label: string;
            apiKey: string;
            model?: string;
        };
        OpenAiConnectionUpdate: {
            /** @constant */
            provider: "openai";
            label: string;
            apiKey: string;
            model?: string;
            version: number;
        };
        AnthropicConnection: {
            /** @constant */
            provider: "anthropic";
            label: string;
            apiKey: string;
            model?: string;
        };
        AnthropicConnectionUpdate: {
            /** @constant */
            provider: "anthropic";
            label: string;
            apiKey: string;
            model?: string;
            version: number;
        };
        AdPlatformCapability: {
            /** @enum {string} */
            operation: "account_discovery" | "local_validation" | "provider_validation" | "create_paused" | "activate" | "pause" | "change_budget" | "insights" | "campaign_discovery";
            /** @enum {string} */
            implementation: "implemented" | "not_implemented";
            /** @enum {string} */
            eligibility: "requires_separate_review";
        };
        AdPlatform: {
            /** @enum {string} */
            id: "meta" | "google_ads" | "tiktok_ads" | "spotify_ads" | "pinterest_ads" | "microsoft_ads" | "linkedin_ads" | "snapchat_ads" | "amazon_ads";
            name: string;
            apiVersion: string;
            /** @enum {string} */
            implementation: "partial" | "not_implemented";
            /** @enum {string} */
            documentation: "sdk_evidence_live_pending";
            /** Format: uri */
            evidenceUrl: string;
            /** Format: date */
            evidenceDate: string;
            /** @enum {string} */
            access: "unavailable" | "verification_snapshot" | "needs_verification" | "not_configured";
            configuredConnections: number;
            verifiedConnections: number;
            discoveredAccounts: number;
            lastCheckedAt: string | null;
            capabilities: components["schemas"]["AdPlatformCapability"][];
            limitations: string[];
            nativeFormats: {
                format: string;
                operations: ("publish" | "pause" | "resume" | "change_budget" | "sync_metrics")[];
                limitation: string;
            }[];
        };
        AdPlatformList: {
            items: components["schemas"]["AdPlatform"][];
        };
        LegacyDestinationOperation: {
            /** Format: uuid */
            id: string;
            /** @enum {string} */
            operation: "publish" | "pause" | "resume" | "change_budget" | "sync_metrics" | "decision";
            /** @enum {string} */
            state: "queued" | "running" | "complete" | "failed" | "uncertain" | "cancelled";
            code: string | null;
            /** Format: date-time */
            updatedAt: string;
            /** @enum {string} */
            scope: "legacy_shared";
        };
        CampaignDestination: {
            /** Format: uuid */
            id: string;
            /** @enum {string} */
            provider: "meta" | "google_ads";
            /** Format: date-time */
            createdAt: string;
            /** @enum {string} */
            publication: "confirmed" | "unconfirmed" | "partial_resources" | "not_confirmed";
            /** @enum {string} */
            configuration: "paused" | "active" | "completed" | "unknown" | "not_observed";
            /** @enum {string} */
            moderation: "not_reported";
            /** @enum {string} */
            delivery: "not_reported";
            externalCampaignId: string | null;
            confirmedResourceCount: number;
            integrationId: string | null;
            accountId: string | null;
            /** @enum {string} */
            access: "not_bound" | "disconnected" | "verification_snapshot" | "needs_verification";
            lastCheckedAt: string | null;
            latestOperation: components["schemas"]["LegacyDestinationOperation"] | null;
        };
        CampaignDestinationList: {
            /** Format: uuid */
            planId: string;
            planVersion: number;
            items: components["schemas"]["CampaignDestination"][];
        };
        AccountDailyCap: {
            /** @enum {string} */
            provider: "meta" | "google_ads" | "pinterest_ads" | "microsoft_ads" | "tiktok_ads" | "amazon_ads" | "linkedin_ads" | "snapchat_ads" | "spotify_ads";
            accountId: string;
            /** @enum {string} */
            currency: "BRL" | "USD" | "EUR";
            dailyCapMinor: string;
        };
        TiktokAdsConnection: {
            /** @constant */
            provider: "tiktok_ads";
            label: string;
            accessToken: string;
            accountId: string;
        };
        TiktokAdsConnectionUpdate: {
            /** @constant */
            provider: "tiktok_ads";
            label: string;
            accessToken: string;
            accountId: string;
            version: number;
        };
        SpotifyAdsConnection: {
            /** @constant */
            provider: "spotify_ads";
            label: string;
            accessToken: string;
            accountId: string;
        };
        SpotifyAdsConnectionUpdate: {
            /** @constant */
            provider: "spotify_ads";
            label: string;
            accessToken: string;
            accountId: string;
            version: number;
        };
        PinterestAdsConnection: {
            /** @constant */
            provider: "pinterest_ads";
            label: string;
            accessToken: string;
        };
        PinterestAdsConnectionUpdate: {
            /** @constant */
            provider: "pinterest_ads";
            label: string;
            accessToken: string;
            version: number;
        };
        MicrosoftAdsConnection: {
            /** @constant */
            provider: "microsoft_ads";
            label: string;
            accessToken: string;
            developerToken: string;
        };
        MicrosoftAdsConnectionUpdate: {
            /** @constant */
            provider: "microsoft_ads";
            label: string;
            accessToken: string;
            developerToken: string;
            version: number;
        };
        LinkedinAdsConnection: {
            /** @constant */
            provider: "linkedin_ads";
            label: string;
            accessToken: string;
        };
        LinkedinAdsConnectionUpdate: {
            /** @constant */
            provider: "linkedin_ads";
            label: string;
            accessToken: string;
            version: number;
        };
        SnapchatAdsConnection: {
            /** @constant */
            provider: "snapchat_ads";
            label: string;
            accessToken: string;
            accountId: string;
        };
        SnapchatAdsConnectionUpdate: {
            /** @constant */
            provider: "snapchat_ads";
            label: string;
            accessToken: string;
            accountId: string;
            version: number;
        };
        AmazonAdsConnection: {
            /** @constant */
            provider: "amazon_ads";
            label: string;
            accessToken: string;
            clientId: string;
            /** @enum {string} */
            region: "na" | "eu" | "fe";
        };
        AmazonAdsConnectionUpdate: {
            /** @constant */
            provider: "amazon_ads";
            label: string;
            accessToken: string;
            clientId: string;
            /** @enum {string} */
            region: "na" | "eu" | "fe";
            version: number;
        };
        DashboardMetrics: {
            /** @enum {string} */
            availability: "available" | "partial" | "not_collected" | "unsupported";
            impressions: string | null;
            clicks: string | null;
            costMicros: string | null;
            currency: string | null;
            timeZone: string | null;
            /** Format: date-time */
            collectionStartedAt: string | null;
            /** Format: date-time */
            lastCollectedAt: string | null;
            /** Format: date-time */
            sourceDataAsOf: string | null;
            complete: boolean;
        };
        DashboardCampaign: {
            /** Format: uuid */
            planId: string;
            name: string;
            /** @enum {string} */
            state: "draft" | "review" | "publishing" | "paused" | "active" | "completed" | "failed" | "attention" | "archived";
            destinations: components["schemas"]["CampaignDestination"][];
            metrics: components["schemas"]["DashboardMetrics"];
            metricSeries: components["schemas"]["DashboardMetricSeries"][];
        };
        DashboardSnapshot: {
            /** Format: date-time */
            generatedAt: string;
            /** @constant */
            scope: "gaia_managed";
            /** @constant */
            pollAfterSeconds: 15;
            platforms: components["schemas"]["AdPlatformList"];
            campaigns: components["schemas"]["DashboardCampaign"][];
            jobs: components["schemas"]["JobList"];
            coverage: {
                includedPlans: number;
                /** @constant */
                planLimit: 100;
                truncated: boolean;
                metricsComplete: boolean;
                expectedCampaigns: number;
                observedCampaigns: number;
            };
            warnings: string[];
            /** Format: date */
            from: string;
            /** Format: date */
            to: string;
            spendByCurrency: components["schemas"]["DashboardCurrency"][];
        };
        DashboardMetricSeries: {
            /** @enum {string} */
            provider: "meta" | "google_ads";
            accountId: string;
            externalCampaignId: string;
            /** Format: date */
            observationFrom: string;
            /** Format: date */
            observationTo: string;
            metrics: components["schemas"]["DashboardMetrics"];
        };
        DashboardCurrency: {
            currency: string;
            timeZone: string;
            /** Format: date */
            from: string;
            /** Format: date */
            to: string;
            knownSubtotalMicros: string | null;
            totalMicros: string | null;
            observedCampaigns: number;
            complete: boolean;
            /** Format: date-time */
            lastCollectedAt: string | null;
            /** Format: date-time */
            sourceDataAsOf: string | null;
        };
        /** @enum {string} */
        InventoryProvider: "meta" | "google_ads" | "pinterest_ads";
        InventorySyncRequest: {
            /** Format: uuid */
            integrationId: string;
            accountId: string;
        };
        InventoryJob: {
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            accountId: string;
            /** Format: uuid */
            integrationId: string;
            provider: components["schemas"]["InventoryProvider"];
            /** @enum {string} */
            state: "queued" | "running" | "complete" | "failed" | "limited";
            code: string | null;
            pages: number;
            observedCount: number;
            /** @enum {string} */
            scope: "not_removed" | "provider_default_listing";
            complete: boolean;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            completedAt: string | null;
        };
        InventoryAccount: {
            /** Format: uuid */
            id: string;
            provider: components["schemas"]["InventoryProvider"];
            externalId: string;
            name: string;
            currency: string | null;
            timeZone: string | null;
            /** Format: date-time */
            lastCheckedAt: string | null;
            availableGrants: number;
        };
        InventoryCampaign: {
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            accountId: string;
            externalId: string;
            name: string;
            /** @enum {string} */
            configuration: "active" | "paused" | "completed" | "removed" | "unknown";
            nativeStatus: string;
            /** Format: date-time */
            lastObservedAt: string;
            /** Format: uuid */
            sourceJobId: string;
            sourceComplete: boolean;
            linkedPlanIds: string[];
            /** @enum {string} */
            origin: "external_discovered" | "gaia_linked";
            /** @constant */
            control: "read_only";
        };
        InventorySnapshot: {
            /** Format: date-time */
            generatedAt: string;
            accounts: components["schemas"]["InventoryAccount"][];
            accountsTruncated: boolean;
            campaigns: components["schemas"]["InventoryCampaign"][];
            /** Format: uuid */
            nextCursor: string | null;
            jobs: components["schemas"]["InventoryJob"][];
            warnings: string[];
        };
        OperationSelection: {
            dailyBudgetMinor: string | null;
            version: number;
            from: string | null;
            to: string | null;
            destinationIds: string[];
            /** Format: uuid */
            planId: string;
        };
        OperationReviewRequest: {
            /** @enum {string} */
            action: "pause" | "resume" | "change_budget" | "sync_metrics";
            items: components["schemas"]["OperationSelection"][];
        };
        OperationReviewItem: {
            /** Format: uuid */
            planId: string;
            planName: string;
            destinationIds: string[];
            /** @enum {string} */
            status: "ready" | "blocked";
            code: string | null;
            summary: string;
        };
        OperationReview: {
            /** @constant */
            scope: "managed_plans_legacy_jobs";
            /** Format: uuid */
            approvalId: string | null;
            confirmation: string | null;
            /** Format: date-time */
            expiresAt: string | null;
            canApprove: boolean;
            /** @enum {string} */
            action: "pause" | "resume" | "change_budget" | "sync_metrics";
            items: components["schemas"]["OperationReviewItem"][];
        };
        OperationApproveRequest: {
            /** Format: uuid */
            approvalId: string;
            confirmation: string;
        };
        OperationChild: {
            /** Format: uuid */
            planId: string;
            planName: string;
            destinationIds: string[];
            /** Format: uuid */
            jobId: string | null;
            /** @enum {string} */
            state: "blocked" | "queued" | "running" | "complete" | "failed" | "uncertain" | "cancelled";
            code: string | null;
            cancelCode: string | null;
        };
        UnifiedOperation: {
            /** Format: uuid */
            id: string;
            /** @constant */
            scope: "managed_plans_legacy_jobs";
            /** @enum {string} */
            action: "pause" | "resume" | "change_budget" | "sync_metrics";
            /** @enum {string} */
            state: "running" | "attention" | "partial" | "complete" | "failed" | "cancelled";
            /** Format: date-time */
            createdAt: string;
            items: components["schemas"]["OperationChild"][];
        };
        OperationList: {
            items: components["schemas"]["UnifiedOperation"][];
        };
        OperationPlanList: {
            items: {
                plan: components["schemas"]["Plan"];
                destinations: components["schemas"]["CampaignDestination"][];
            }[];
            possiblyTruncated: boolean;
        };
        NativeDraftInput: {
            /** @enum {string} */
            provider: "pinterest_ads" | "microsoft_ads" | "tiktok_ads" | "amazon_ads" | "linkedin_ads" | "snapchat_ads" | "spotify_ads";
            format: string;
            accountId: string;
            name: string;
            currency: string;
            configuration: {
                [key: string]: unknown;
            };
        };
        NativeDraft: {
            /** @enum {string} */
            provider: "pinterest_ads" | "microsoft_ads" | "tiktok_ads" | "amazon_ads" | "linkedin_ads" | "snapchat_ads" | "spotify_ads";
            format: string;
            accountId: string;
            name: string;
            currency: string;
            configuration: {
                [key: string]: unknown;
            };
            dailyBudgetMinor: string;
            reservedBudgetMinor?: string;
        };
        NativeReceipt: {
            externalId: string;
            kind: string;
            parentId?: string;
            /** @enum {string} */
            configuredState?: "paused" | "active" | "unknown";
        };
        NativePublication: {
            campaignId: string;
            resources: components["schemas"]["NativeReceipt"][];
        };
        NativeDestination: {
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            integrationId: string;
            draft: components["schemas"]["NativeDraft"];
            version: number;
            /** @enum {string} */
            configuration: "not_observed" | "paused" | "active" | "completed" | "unknown";
            publication: components["schemas"]["NativePublication"] | null;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
        };
        NativeJob: {
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            destinationId: string;
            /** @enum {string} */
            action: "publish" | "pause" | "resume" | "change_budget" | "sync_metrics";
            /** @enum {string} */
            state: "queued" | "running" | "complete" | "failed" | "uncertain" | "cancelled";
            code: string | null;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            steps: {
                key: string;
                /** @enum {string} */
                state: "sending" | "confirmed" | "uncertain";
                receipt: components["schemas"]["NativeReceipt"] | null;
            }[];
            reportRequested: boolean;
            nextAttemptAt: string | null;
        };
        NativeCampaignList: {
            items: components["schemas"]["NativeDestination"][];
            jobs: components["schemas"]["NativeJob"][];
            catalog: {
                /** @enum {string} */
                provider: "pinterest_ads" | "microsoft_ads" | "tiktok_ads" | "amazon_ads" | "linkedin_ads" | "snapchat_ads" | "spotify_ads";
                format: string;
                operations: ("publish" | "pause" | "resume" | "change_budget" | "sync_metrics")[];
                limitation: string;
            }[];
            observations: {
                /** Format: uuid */
                id: string;
                /** Format: uuid */
                destinationId: string;
                /** @enum {string} */
                kind: "configuration" | "metrics" | "late_receipt";
                context: {
                    [key: string]: unknown;
                };
                observation: {
                    [key: string]: unknown;
                };
                /** Format: date-time */
                collectedAt: string;
            }[];
        };
        NativeCampaignCreate: {
            /** Format: uuid */
            integrationId: string;
            draft: components["schemas"]["NativeDraftInput"];
        };
        NativeActionRequest: {
            version: number;
            /** @enum {string} */
            action: "publish" | "pause" | "resume" | "change_budget" | "sync_metrics";
            budgetMinor: string | null;
            from: string | null;
            to: string | null;
        };
        NativeReview: {
            /** Format: uuid */
            approvalId: string;
            confirmation: string;
            /** Format: date-time */
            expiresAt: string;
            summary: string;
            account: {
                id: string;
                currency: string;
                timeZone: string;
            };
        };
        NativeApprove: {
            /** Format: uuid */
            approvalId: string;
            confirmation: string;
        };
        NativeResourceRequest: {
            /** Format: uuid */
            integrationId: string;
            accountId: string;
            format: string;
            /** @enum {string} */
            kind: "assets" | "locations" | "posts" | "creatives" | "videos" | "images" | "identities" | "products" | "pins";
            query: string | null;
        };
        NativeResourceList: {
            truncated: boolean;
            items: {
                id: string;
                name: string;
                type: string;
                attributes: {
                    [key: string]: string;
                };
            }[];
        };
        BillingSnapshot: {
            /** @enum {unknown} */
            mode: "disabled" | "unconfigured" | "test" | "live";
            configured: boolean;
            /** @constant */
            amountMinor: "7990";
            /** @constant */
            currency: "BRL";
            /** @constant */
            interval: "month";
            /** @constant */
            unit: "workspace";
            /** @constant */
            includesAdvertising: true;
            status: string;
            reason: string;
            paid: boolean;
            publishingAllowed: boolean;
            /** Format: date-time */
            periodEnd: string | null;
            /** Format: date-time */
            paidThrough: string | null;
            cancelAtPeriodEnd: boolean;
            /** @enum {unknown} */
            paymentState: "paid" | "pending" | "action_required" | "refunded" | "disputed" | "unverified";
            canManage: boolean;
            /** Format: date-time */
            verifiedAt: string | null;
            hasCustomer: boolean;
        };
        BillingLink: {
            /** Format: uri */
            url: string;
        };
        BillingProfile: {
            /** @enum {unknown} */
            personType: "individual" | "company";
            /** @constant */
            verified: false;
        };
        BillingProfileInput: {
            /** @enum {unknown} */
            personType: "individual" | "company";
        };
        BillingInvoices: {
            items: {
                id: string;
                status: string;
                currency: string;
                amountDueMinor: string;
                amountPaidMinor: string;
                /** Format: date-time */
                createdAt: string;
                /** Format: uri */
                url: string | null;
            }[];
            hasMore: boolean;
        };
        BillingWebhookReceipt: {
            /** @constant */
            received: true;
        };
        LiveVoiceRequest: {
            /** Format: uuid */
            integrationId: string;
            offerSdp: string;
            /** @enum {string} */
            model: "gpt-realtime-2.1-mini" | "gpt-realtime-2.1";
            /** @enum {string} */
            language: "pt-BR" | "en" | "es";
            /** @enum {string} */
            voice: "marin" | "cedar";
            instructions?: string;
            /** @constant */
            consent: true;
        };
        LiveVoiceSession: {
            /** Format: uuid */
            sessionId: string;
            answerSdp: string;
            /** @enum {string} */
            model: "gpt-realtime-2.1-mini" | "gpt-realtime-2.1";
            /** Format: date-time */
            expiresAt: string;
            /** @constant */
            actionsExecuted: false;
        };
        LiveVoiceEndResult: {
            /** @constant */
            closed: true;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    getLive: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful live dependency check */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Live"];
                };
            };
            /** @description Typed operational error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getReady: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful live dependency check */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Ready"];
                };
            };
            /** @description Typed operational error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get_auth_bootstrap: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado confirmado pela aplicação. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AuthBootstrap"];
                };
            };
            /** @description Falha com mensagem segura e referência. */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post_auth_register: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
                "X-CSRF-Token": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RegisterRequest"];
            };
        };
        responses: {
            /** @description Resultado confirmado pela aplicação. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RegisterResult"];
                };
            };
            /** @description Falha com mensagem segura e referência. */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post_auth_login: {
        parameters: {
            query?: never;
            header: {
                "X-CSRF-Token": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LoginRequest"];
            };
        };
        responses: {
            /** @description Resultado confirmado pela aplicação. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Session"];
                };
            };
            /** @description Falha com mensagem segura e referência. */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get_auth_session: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado confirmado pela aplicação. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SessionProof"];
                };
            };
            /** @description Falha com mensagem segura e referência. */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post_auth_refresh: {
        parameters: {
            query?: never;
            header: {
                "X-CSRF-Token": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Empty"];
            };
        };
        responses: {
            /** @description Resultado confirmado pela aplicação. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Session"];
                };
            };
            /** @description Falha com mensagem segura e referência. */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post_auth_logout: {
        parameters: {
            query?: never;
            header: {
                "X-CSRF-Token": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Empty"];
            };
        };
        responses: {
            /** @description Resultado confirmado pela aplicação. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Falha com mensagem segura e referência. */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get_auth_sessions: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado confirmado pela aplicação. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SessionList"];
                };
            };
            /** @description Falha com mensagem segura e referência. */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    delete_auth_sessions_sessionId: {
        parameters: {
            query?: never;
            header: {
                "X-CSRF-Token": string;
            };
            path: {
                sessionId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado confirmado pela aplicação. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SessionRevoked"];
                };
            };
            /** @description Falha com mensagem segura e referência. */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post_auth_recovery_key: {
        parameters: {
            query?: never;
            header: {
                "X-CSRF-Token": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PasswordRecoveryKeyRequest"];
            };
        };
        responses: {
            /** @description Resultado confirmado pela aplicação. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PasswordRecoveryKeyResult"];
                };
            };
            /** @description Falha com mensagem segura e referência. */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post_auth_recovery_reset: {
        parameters: {
            query?: never;
            header: {
                "X-CSRF-Token": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PasswordRecoveryResetRequest"];
            };
        };
        responses: {
            /** @description Resultado confirmado pela aplicação. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PasswordRecoveryResetResult"];
                };
            };
            /** @description Falha com mensagem segura e referência. */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post_auth_password: {
        parameters: {
            query?: never;
            header: {
                "X-CSRF-Token": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PasswordChangeRequest"];
            };
        };
        responses: {
            /** @description Resultado confirmado pela aplicação. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Session"];
                };
            };
            /** @description Falha com mensagem segura e referência. */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get_workspaces: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado confirmado pela aplicação. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WorkspaceList"];
                };
            };
            /** @description Falha com mensagem segura e referência. */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post_workspaces: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["WorkspaceCreate"];
            };
        };
        responses: {
            /** @description Resultado confirmado pela aplicação. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Workspace"];
                };
            };
            /** @description Falha com mensagem segura e referência. */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get_workspaces_workspaceId_members: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado confirmado pela aplicação. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MemberList"];
                };
            };
            /** @description Falha com mensagem segura e referência. */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post_workspaces_workspaceId_invitations: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["InviteCreate"];
            };
        };
        responses: {
            /** @description Resultado confirmado pela aplicação. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Invitation"];
                };
            };
            /** @description Falha com mensagem segura e referência. */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post_invitations_accept: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["InvitationAccept"];
            };
        };
        responses: {
            /** @description Resultado confirmado pela aplicação. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["InvitationAccepted"];
                };
            };
            /** @description Falha com mensagem segura e referência. */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    delete_workspaces_workspaceId_members_userId: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
                userId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado confirmado pela aplicação. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MemberChanged"];
                };
            };
            /** @description Falha com mensagem segura e referência. */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    patch_workspaces_workspaceId_members_userId: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
                userId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MemberChange"];
            };
        };
        responses: {
            /** @description Resultado confirmado pela aplicação. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MemberChanged"];
                };
            };
            /** @description Falha com mensagem segura e referência. */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get_workspaces_workspaceId_integrations: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado confirmado pela aplicação. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["IntegrationList"];
                };
            };
            /** @description Falha com mensagem segura e referência. */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post_workspaces_workspaceId_integrations: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ConnectionCreate"];
            };
        };
        responses: {
            /** @description Resultado confirmado pela aplicação. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Integration"];
                };
            };
            /** @description Falha com mensagem segura e referência. */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    put_workspaces_workspaceId_integrations_integrationId: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
                integrationId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ConnectionUpdate"];
            };
        };
        responses: {
            /** @description Resultado confirmado pela aplicação. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Integration"];
                };
            };
            /** @description Falha com mensagem segura e referência. */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    delete_workspaces_workspaceId_integrations_integrationId: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
                integrationId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["VersionRequest"];
            };
        };
        responses: {
            /** @description Resultado confirmado pela aplicação. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Integration"];
                };
            };
            /** @description Falha com mensagem segura e referência. */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get_workspaces_workspaceId_audit: {
        parameters: {
            query?: {
                before?: string;
            };
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado confirmado pela aplicação. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AuditList"];
                };
            };
            /** @description Falha com mensagem segura e referência. */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getCampaignList19: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CampaignList"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    postCampaign20: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CampaignInput"];
            };
        };
        responses: {
            /** @description Resultado validado */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Campaign"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    putCampaign20: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CampaignUpdate"];
            };
        };
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Campaign"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    postCampaign21: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["VersionRequest"];
            };
        };
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Campaign"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    postIntegration22: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["VersionRequest"];
            };
        };
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Integration"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    postIntegration23: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ModelSelection"];
            };
        };
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Integration"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    postAssistantResponse24: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AssistantRequest"];
            };
        };
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AssistantResponse"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post__command: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CommandRequest"];
            };
        };
        responses: {
            /** @description Resultado validado */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CommandResult"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get__plans: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlanList"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post__plans: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PlanCreate"];
            };
        };
        responses: {
            /** @description Resultado validado */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Plan"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get__plans_id: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Plan"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    put__plans_id: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PlanSave"];
            };
        };
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Plan"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post__plans_id_review: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["TargetsRequest"];
            };
        };
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PublicationReview"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post__plans_id_publish: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ApproveRequest"];
            };
        };
        responses: {
            /** @description Resultado validado */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MarketingJob"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    "post__plans_id_action-review": {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ActionRequest"];
            };
        };
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ActionReview"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post__plans_id_actions: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ApproveRequest"];
            };
        };
        responses: {
            /** @description Resultado validado */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MarketingJob"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get__plans_id_remote: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RemoteCampaignList"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get__jobs: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["JobList"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get__jobs_id: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MarketingJob"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get__media: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MediaList"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post__media: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "image/png": string;
                "image/jpeg": string;
            };
        };
        responses: {
            /** @description Resultado validado */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MediaAsset"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post__integrations_id_resources: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ResourceQuery"];
            };
        };
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ResourceList"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get__policies: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PolicySettings"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    put__policies: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PolicyUpdate"];
            };
        };
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PolicySettings"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    "post__policies_global-switch": {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GlobalSwitchUpdate"];
            };
        };
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PolicySettings"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get__plans_id_metrics: {
        parameters: {
            query: {
                from: string;
                to: string;
                provider?: "meta" | "google_ads";
            };
            header?: never;
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MetricsReport"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get__decisions: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DecisionList"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post__plans_id_decisions: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DecisionRequest"];
            };
        };
        responses: {
            /** @description Resultado validado */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Decision"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post__decisions_id: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DecisionApproval"];
            };
        };
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Decision"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get__media_id: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "image/png": string;
                    "image/jpeg": string;
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get_workspaces_workspaceId_contacts: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ContactList"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post_workspaces_workspaceId_contacts: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ContactInput"];
            };
        };
        responses: {
            /** @description Resultado validado */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Contact"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    put_workspaces_workspaceId_contacts_id_: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ContactUpdate"];
            };
        };
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Contact"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post_workspaces_workspaceId_integrations_id_templates: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MessageTemplateList"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post_workspaces_workspaceId_notifications_review: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MessageReviewRequest"];
            };
        };
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MessageReview"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get_workspaces_workspaceId_notifications: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NotificationList"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post_workspaces_workspaceId_notifications: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MessageApprove"];
            };
        };
        responses: {
            /** @description Resultado validado */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Notification"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post_workspaces_workspaceId_plans_id_archive: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["VersionRequest"];
            };
        };
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Plan"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post_workspaces_workspaceId_plans_id_duplicate: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PlanDuplicate"];
            };
        };
        responses: {
            /** @description Resultado validado */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Plan"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post_workspaces_workspaceId_plans_id_refresh: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RemoteCampaignList"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post_workspaces_workspaceId_recovery_authorize: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RecoveryAuthorize"];
            };
        };
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RecoveryGrant"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get_workspaces_workspaceId_recovery_automatic: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AutomaticBackupList"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post_workspaces_workspaceId_recovery_automatic_id_restore: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AutomaticRestore"];
            };
        };
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RecoveryResult"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post_workspaces_workspaceId_recovery_export: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RecoveryExport"];
            };
        };
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/octet-stream": string;
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post_workspaces_workspaceId_recovery_restore: {
        parameters: {
            query?: never;
            header: {
                "X-Recovery-Grant": string;
                "X-Backup-Passphrase": string;
            };
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/octet-stream": string;
            };
        };
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RecoveryResult"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post_workspaces_workspaceId_integrations_id_transcribe: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "audio/webm": string;
                "audio/ogg": string;
                "audio/wav": string;
                "audio/mpeg": string;
            };
        };
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["VoiceTranscript"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get_workspaces_workspaceId_plans_id_metrics_csv: {
        parameters: {
            query: {
                from: string;
                to: string;
                provider?: "meta" | "google_ads";
            };
            header?: never;
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "text/csv": string;
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get_webhooks_whatsapp_workspaceId_id_: {
        parameters: {
            query: {
                "hub.mode": "subscribe";
                "hub.verify_token": string;
                "hub.challenge": string;
            };
            header?: never;
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "text/plain": string;
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post_webhooks_whatsapp_workspaceId_id_: {
        parameters: {
            query?: never;
            header: {
                "X-Hub-Signature-256": string;
            };
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": string;
            };
        };
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WebhookReceived"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get_plan_metrics_comparison: {
        parameters: {
            query: {
                from: string;
                to: string;
                provider?: "meta" | "google_ads";
            };
            header?: never;
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Comparação de períodos e variações observadas */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MetricsComparison"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get_AdPlatformList: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdPlatformList"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get_CampaignDestinationList: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CampaignDestinationList"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    cancel_job_before_send: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MarketingJob"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get_DashboardSnapshot: {
        parameters: {
            query?: {
                /** @description Inclusive report date in the account time zone; maximum 90 days. */
                from?: string;
                /** @description Inclusive report date in the account time zone; maximum 90 days. */
                to?: string;
            };
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DashboardSnapshot"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get_InventorySnapshot: {
        parameters: {
            query?: {
                after?: string;
                accountId?: string;
            };
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["InventorySnapshot"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    post_InventorySync: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["InventorySyncRequest"];
            };
        };
        responses: {
            /** @description Resultado validado */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["InventoryJob"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get_InventoryJob: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["InventoryJob"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    "get_OperationList_campaign-operations": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OperationList"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    "post_UnifiedOperation_campaign-operations": {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["OperationApproveRequest"];
            };
        };
        responses: {
            /** @description Resultado validado */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UnifiedOperation"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    "get_UnifiedOperation_campaign-operations_id": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UnifiedOperation"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    "post_OperationReview_campaign-operations_review": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["OperationReviewRequest"];
            };
        };
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OperationReview"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    "post_UnifiedOperation_campaign-operations_id_cancel": {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UnifiedOperation"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    get_OperationPlanList_campaign_operation_plans: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OperationPlanList"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    "get_NativeCampaignList__api_v1_workspaces_workspaceId_native-campaigns": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Native operation response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NativeCampaignList"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    "post_NativeDestination__api_v1_workspaces_workspaceId_native-campaigns": {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["NativeCampaignCreate"];
            };
        };
        responses: {
            /** @description Native operation response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NativeDestination"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    "post_NativeReview__api_v1_workspaces_workspaceId_native-campaigns_id_review": {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["NativeActionRequest"];
            };
        };
        responses: {
            /** @description Native operation response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NativeReview"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    "post_NativeJob__api_v1_workspaces_workspaceId_native-campaigns_id_jobs": {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["NativeApprove"];
            };
        };
        responses: {
            /** @description Native operation response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NativeJob"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    "post_NativeJob__api_v1_workspaces_workspaceId_native-campaigns_jobs_id_cancel": {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: {
            content: {
                "application/json": Record<string, never>;
            };
        };
        responses: {
            /** @description Native operation response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NativeJob"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    discoverNativeResources: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["NativeResourceRequest"];
            };
        };
        responses: {
            /** @description Owned provider resources with explicit truncation. Read-only provider queries. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NativeResourceList"];
                };
            };
        };
    };
    billing_get_snapshot: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resposta de cobrança autorizada */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BillingSnapshot"];
                };
            };
            /** @description Erro de cobrança ou autorização */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    billing_post__checkout: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Empty"];
            };
        };
        responses: {
            /** @description Resposta de cobrança autorizada */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BillingLink"];
                };
            };
            /** @description Erro de cobrança ou autorização */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    billing_post__portal: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Empty"];
            };
        };
        responses: {
            /** @description Resposta de cobrança autorizada */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BillingLink"];
                };
            };
            /** @description Erro de cobrança ou autorização */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    billing_post__sync: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Empty"];
            };
        };
        responses: {
            /** @description Resposta de cobrança autorizada */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BillingSnapshot"];
                };
            };
            /** @description Erro de cobrança ou autorização */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    billing_get__invoices: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resposta de cobrança autorizada */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BillingInvoices"];
                };
            };
            /** @description Erro de cobrança ou autorização */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    billing_get__profile: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resposta de cobrança autorizada */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BillingProfile"];
                };
            };
            /** @description Erro de cobrança ou autorização */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    billing_put__profile: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["BillingProfileInput"];
            };
        };
        responses: {
            /** @description Resposta de cobrança autorizada */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BillingProfile"];
                };
            };
            /** @description Erro de cobrança ou autorização */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    stripe_webhook: {
        parameters: {
            query?: never;
            header: {
                "Stripe-Signature": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    [key: string]: unknown;
                };
            };
        };
        responses: {
            /** @description Resposta de cobrança autorizada */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BillingWebhookReceipt"];
                };
            };
            /** @description Erro de cobrança ou autorização */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    start_live_voice: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                workspaceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LiveVoiceRequest"];
            };
        };
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LiveVoiceSession"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    end_live_voice: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                workspaceId: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Resultado validado */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LiveVoiceEndResult"];
                };
            };
            /** @description Erro seguro */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
}
