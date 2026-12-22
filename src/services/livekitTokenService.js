import { AccessToken } from 'livekit-server-sdk';

function getLiveKitConfig() {
  return {
    url: process.env.LIVEKIT_URL || 'ws://localhost:7880',
    apiKey: process.env.LIVEKIT_API_KEY,
    apiSecret: process.env.LIVEKIT_API_SECRET
  };
}

export function createParticipantToken({ identity, roomName, metadata = {} }) {
  if (!identity) {
    throw new Error('LiveKit participant identity is required');
  }

  if (!roomName) {
    throw new Error('LiveKit roomName is required');
  }

  const { apiKey, apiSecret } = getLiveKitConfig();
  if (!apiKey || !apiSecret) {
    throw new Error('LiveKit is not configured: LIVEKIT_API_KEY and LIVEKIT_API_SECRET are required.');
  }

  const token = new AccessToken(apiKey, apiSecret, {
    identity: String(identity),
    ttl: '1h',
    metadata: JSON.stringify(metadata)
  });

  token.addGrant({
    roomJoin: true,
    room: roomName,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true
  });

  return token.toJwt();
}

export function getLiveKitUrl() {
  return getLiveKitConfig().url;
}
