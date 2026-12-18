'use strict';
function check(env) {
  const staging = env.EAS_BUILD_PROFILE === 'communications-staging';
  if (!staging && env.EXPO_PUBLIC_NUMBER_PILOT !== 'true' && !env.EXPO_PUBLIC_COMMUNICATIONS_URL) return;
  if (!staging || env.EXPO_PUBLIC_NUMBER_PILOT !== 'true')
    throw Error('Number pilot requires the communications-staging profile and explicit enablement.');
  if (env.EXPO_PUBLIC_COMMUNICATIONS_URL !== 'https://property.whatslandlord.com/communications-staging/team/' ||
      env.EXPO_NO_DOTENV !== '1')
    throw Error('Communications staging requires its pinned employee URL and disabled dotenv loading.');
  const raw = env.EXPO_PUBLIC_API_URL || '';
  const url = new URL(raw);
  if (url.protocol !== 'https:' || raw !== url.origin + '/api/v1' || url.port ||
      !/^(?:[a-z0-9-]+\.)*(?:[a-z0-9-]+-)?staging(?:-[a-z0-9-]+)?\.[a-z0-9.-]+$/.test(url.hostname) ||
      /(?:^|[.-])production(?:[.-]|$)/.test(url.hostname) ||
      url.hostname.split('.').some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
      /\.(invalid|example|localhost|test)$/.test(url.hostname))
    throw Error('Set EXPO_PUBLIC_API_URL to the approved HTTPS staging client backend ending in /api/v1.');
}
module.exports = check;
if (require.main === module) check(process.env);
