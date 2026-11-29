const NETWORK_TIP =
  'Use the same Wi-Fi on both (not a guest network) and turn off any VPN. Or use this device\u2019s camera instead.';

export function describeLinkError(err: unknown): { title: string; detail: string } {
  const type = (err as { type?: unknown } | null)?.type;
  const message = err instanceof Error ? err.message : String(err);
  switch (type) {
    case 'peer-unavailable':
      return { title: 'Display not found', detail: 'Reopen the display page and scan the new QR code.' };
    case 'network':
    case 'server-error':
    case 'socket-error':
    case 'socket-closed':
      return { title: "Can't reach the pairing service", detail: 'Check the internet connection on both devices.' };
    case 'webrtc':
      return { title: "Phone and laptop can't see each other", detail: NETWORK_TIP };
    case 'browser-incompatible':
      return { title: "This browser can't connect", detail: 'Use Chrome on the phone and Chrome or Edge on the laptop.' };
  }
  if (/ICE/i.test(message)) return { title: "Phone and laptop can't see each other", detail: NETWORK_TIP };
  return { title: 'Connection failed', detail: message };
}
