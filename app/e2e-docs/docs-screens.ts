export const AUTHED_SCREENS: ReadonlyArray<{ name: string; path: string }> = [
  { name: 'home', path: '/' },
  { name: 'discover', path: '/discover' },
  { name: 'favorites', path: '/favorites' },
  { name: 'search', path: '/search?q=ridership' },

  { name: 'queries-list', path: '/queries' },
  { name: 'query-view', path: '/queries/1' },
  { name: 'query-editor', path: '/queries/1/source' },
  { name: 'query-new', path: '/queries/new' },
  { name: 'choropleth-view', path: '/queries/12' },

  { name: 'dashboards-list', path: '/dashboards' },
  { name: 'dashboard-view', path: '/dashboards/1' },
  { name: 'viz-gallery', path: '/dashboards/5' },
  { name: 'present-mode', path: '/present/1' },
  { name: 'wall', path: '/wall' },

  { name: 'kpis-list', path: '/kpis' },
  { name: 'kpi-detail', path: '/kpis/on-time-performance' },
  { name: 'kpi-edit', path: '/kpis/on-time-performance/edit' },
  { name: 'kpi-new', path: '/kpis/new' },

  { name: 'reports-list', path: '/reports' },
  { name: 'report-view', path: '/reports/service-reliability-review' },
  { name: 'report-editor', path: '/reports/service-reliability-review/edit' },
  { name: 'report-new', path: '/reports/new' },

  { name: 'data-catalog', path: '/data' },
  { name: 'dataset-detail', path: '/data/dataset/route-ridership-daily' },
  { name: 'domain-hub', path: '/data/transit' },

  { name: 'captures', path: '/captures' },
  { name: 'schedules', path: '/schedules' },

  { name: 'alerts-list', path: '/alerts' },
  { name: 'alert-detail', path: '/alerts/1' },
  { name: 'alert-new', path: '/alerts/new' },
  { name: 'destinations-list', path: '/destinations' },
  { name: 'destination-detail', path: '/destinations/1' },

  { name: 'connect-apis', path: '/connect/apis' },
  { name: 'connect-mcp', path: '/connect/mcp' },
  { name: 'connect-feeds', path: '/connect/feeds' },
  { name: 'connect-feed-new', path: '/connect/feeds/new' },
  { name: 'connect-feed-detail', path: '/connect/feeds/vehicles-live' },

  { name: 'admin-data-sources', path: '/data-sources' },
  { name: 'data-source-detail', path: '/data-sources/1' },
  { name: 'data-source-new', path: '/data-sources/new' },
  { name: 'admin-team', path: '/users' },
  { name: 'admin-settings', path: '/settings' },
  { name: 'admin-shared-links', path: '/admin/shared-links' },
  { name: 'admin-status', path: '/admin/status' },
  { name: 'admin-jobs', path: '/admin/jobs' },
  { name: 'admin-outdated', path: '/admin/outdated' },
  { name: 'admin-plugins', path: '/admin/plugins' },
]

export const ANONYMOUS_SCREENS: ReadonlyArray<{ name: string; path: string }> = [
  { name: 'login', path: '/login' },
  { name: 'invite', path: '/invite/example-invitation-token' },
  { name: 'reset', path: '/reset/example-reset-token' },
]

export const FORBIDDEN_ON_SCREEN: ReadonlyArray<RegExp> = [
  /riits/i,
  /onriits/i,
  /lacmta/i,
  /gurunetwork/i,
  /los angeles/i,
  /\bla county\b/i,
  /\bla metro\b/i,
  /metro rail/i,
  /metro bike/i,
  /metrolink/i,
  /caltrans/i,
  /go511/i,
  /trafficland/i,
  /socaltransport/i,
  /union station/i,
  /freeway service patrol/i,
  /\bfsp\b/i,
  /willowbrook/i,
  /wilshire/i,
  /hollywood/i,
  /crenshaw/i,
  /\bexpo line\b/i,
]

export const NEUTRAL_PACK_PROOF = 'Transportation Overview'
