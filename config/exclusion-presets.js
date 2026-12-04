// Ready-made exclusions for popular services. Each domain also covers all of
// its subdomains (e.g. nflxvideo.net covers every Netflix video server).
// enabledByDefault: whether it starts on for new users (all start off).
module.exports = [
  {
    id: 'netflix',
    name: 'Netflix',
    enabledByDefault: false,
    domains: [
      'netflix.com',
      'netflix.net',
      'nflxvideo.net',
      'nflximg.net',
      'nflximg.com',
      'nflxext.com',
      'nflxso.net'
    ]
  },
  {
    id: 'primevideo',
    name: 'Prime Video',
    enabledByDefault: false,
    domains: [
      'primevideo.com',
      'amazonvideo.com',
      'aiv-cdn.net',
      'aiv-delivery.net',
      'pv-cdn.net',
      'media-amazon.com',
      'atv-ps.amazon.com',
      'atv-ps-eu.amazon.com',
      'atv-ps-fe.amazon.com',
      'atv-ext.amazon.com',
      'atv-ext-eu.amazon.com',
      'atv-ext-fe.amazon.com'
    ]
  },
  {
    // Hotstar became JioHotstar in 2025; both names are still in use.
    id: 'hotstar',
    name: 'JioHotstar',
    enabledByDefault: false,
    domains: [
      'hotstar.com',
      'jiohotstar.com',
      'hotstarext.com',
      'hotstar-cdn.net',
      'jiocinema.com'
    ]
  },
  {
    id: 'spotify',
    name: 'Spotify',
    enabledByDefault: false,
    domains: [
      'spotify.com',
      'scdn.co',
      'spotifycdn.com',
      'spotifycdn.net',
      'pscdn.co',
      'spoti.fi',
      'audio-ak-spotify-com.akamaized.net',
      'audio4-ak-spotify-com.akamaized.net'
    ]
  },
  {
    id: 'reddit',
    name: 'Reddit',
    enabledByDefault: false,
    domains: [
      'reddit.com',
      'redd.it',
      'redditmedia.com',
      'redditstatic.com'
    ]
  }
];
