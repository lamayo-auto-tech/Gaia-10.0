/**
 * Fixed, secret-free error categories for provider troubleshooting.
 * Never pass headers, credentials, response bodies or exception messages.
 */
export function classifyProviderStage(stage, status) {
  if (stage === 'oauth_fetch') return 'OAUTH_NETWORK_ERROR';
  if (stage === 'list_fetch') return 'LIST_NETWORK_ERROR';
  if (stage === 'oauth_response' || stage === 'list_response') {
    const prefix = stage === 'oauth_response' ? 'OAUTH' : 'LIST';
    if (Number.isInteger(status) && status >= 400 && status <= 599)
      return prefix + '_HTTP_' + status;
    return prefix + '_RESPONSE_INVALID';
  }
  return 'UNKNOWN_FAILURE';
}
