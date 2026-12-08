export interface KbStepGuide {
  slug: string;
  problem: string;
  steps: string[];
}

export const KB_STEP_GUIDES: KbStepGuide[] = [
  {
    slug: 'access-your-vps',
    problem: 'A paid server is useless until you can see the address, the login user, and the key.',
    steps: [
      'Sign in at /portal with the same email that paid.',
      'Open Services. A new purchase shows as pending until staff or the orchestrator marks it active.',
      'Open the service. The page lists hostname, IP, SSH user, port, and the key or password that was delivered.',
      'From your computer run ssh user@host -p port. Use the key shown on that page. Do not use a hostname that was never issued.',
      'If the row stays pending, the order is waiting for approval. Staff use Admin → Orders → Approve & Manual Setup. You do not get a shell before that.',
    ],
  },
  {
    slug: 'why-create-asks-for-a-plan',
    problem: 'The panel used to create tunnels, buckets, and workers for a login that had never paid.',
    steps: [
      'Create actions now check the signed-in user for a paid order or an existing service.',
      'If neither exists, the API returns HTTP 402 and the screen tells you to open /vaulthost/pricing.',
      'Start, stop, and restart still work on a server you already own.',
      'Staff identities set in app_metadata are not blocked by this check.',
      'A failed request must not draw a fake resource in the list. Refresh the page. If it is not in the API list, it was not created.',
    ],
  },
  {
    slug: 'vaulttunnel-instead-of-a-public-ingress',
    problem: 'You need a named public path to a service on your laptop or a private port, without opening that port on the firewall.',
    steps: [
      'Purchase a plan on the account you will use.',
      'Open Portal → VaultTunnels and create a tunnel only after that purchase. The form names the tunnel and the local URL, such as http://localhost:3000.',
      'The public name is on elsxglobal.com. There is no separate vaulthost.cloud zone.',
      'Copy the token the API returns and run the connector on the machine that hosts the local port.',
      'If create is refused, you are not entitled yet. Pay first, then create. Do not reuse a token from another account.',
    ],
  },
  {
    slug: 'vaultr2-s3-compatible-storage',
    problem: 'Applications that already speak the S3 API need a bucket and a key on this platform, billed in INR.',
    steps: [
      'Purchase a storage or hosting plan on this login.',
      'Open Portal → VaultR2 Storage and create a bucket. Unpaid accounts receive a payment error instead of a bucket.',
      'Create an access key from the same page after the bucket exists.',
      'Point your S3 client at the endpoint shown in the portal, with that key. Use path-style requests if your client requires them.',
      'Do not expect a bucket that only appeared after a network error. Reload the list from the server.',
    ],
  },
];

export function stepsForSlug(slug: string): KbStepGuide | undefined {
  return KB_STEP_GUIDES.find((g) => g.slug === slug);
}
