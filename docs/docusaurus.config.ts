import {themes as prismThemes} from 'prism-react-renderer';
import type {Config} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';

const config: Config = {
  title: 'Veodyn',
  tagline: 'The open-source data platform for transportation agencies',
  favicon: 'img/favicon.svg',

  url: process.env.DOCS_SITE_URL ?? 'https://veodyn.invalid',
  baseUrl: process.env.DOCS_BASE_URL ?? '/docs/',

  trailingSlash: true,

  onBrokenLinks: 'throw',
  onBrokenAnchors: 'throw',

  markdown: {
    mermaid: true,
  },

  i18n: {
    defaultLocale: 'en',
    locales: ['en'],
  },

  presets: [
    [
      'classic',
      {
        docs: {
          sidebarPath: './sidebars.ts',
          routeBasePath: '/',
        },
        blog: false,
        theme: {
          customCss: './src/css/custom.css',
        },
        ...(process.env.DOCS_GA_ID
          ? {gtag: {trackingID: process.env.DOCS_GA_ID, anonymizeIP: true}}
          : {}),
      } satisfies Preset.Options,
    ],
  ],

  plugins: [
    [
      '@docusaurus/plugin-client-redirects',
      {
        redirects: [
          { from: '/features/monitoring', to: '/features/captures' },
          { from: '/guides/on-time-performance', to: '/use-cases/on-time-performance' },
        ],
      },
    ],
  ],

  themes: [
    [
      '@easyops-cn/docusaurus-search-local',
      {
        hashed: true,
        indexBlog: false,
        docsRouteBasePath: '/',
        highlightSearchTermsOnTargetPage: true,
      },
    ],
    '@docusaurus/theme-mermaid',
  ],

  themeConfig: {
    colorMode: {
      respectPrefersColorScheme: true,
    },
    mermaid: {
      options: {
        layout: 'dagre',
        flowchart: { curve: 'basis' },
      },
    },
    image: 'img/veodyn-social-card.png',
    navbar: {
      title: 'Veodyn',
      logo: {
        alt: 'Veodyn mark',
        src: 'img/logo.svg',
      },
      items: [
        {
          type: 'docSidebar',
          sidebarId: 'docs',
          position: 'left',
          label: 'Docs',
        },
        {
          href: 'https://github.com/veodyn/veodyn-ce',
          label: 'GitHub',
          position: 'right',
        },
      ],
    },
    footer: {
      style: 'dark',
      links: [
        {
          title: 'Documentation',
          items: [
            { label: 'Getting Started', to: '/getting-started' },
            { label: 'Editions', to: '/editions' },
            { label: 'Configuration', to: '/configuration' },
            { label: 'Architecture', to: '/architecture' },
          ],
        },
        {
          title: 'Features',
          items: [
            { label: 'Dashboards', to: '/features/dashboards' },
            { label: 'Queries', to: '/features/queries' },
            { label: 'Visualizations', to: '/features/visualizations' },
            { label: 'Reports', to: '/features/reports' },
          ],
        },
        {
          title: 'Operations',
          items: [
            { label: 'Deployment', to: '/operations/deployment' },
            { label: 'AI Provider', to: '/operations/ai-provider' },
          ],
        },
        {
          title: 'Project',
          items: [
            { label: 'Source (GitHub)', href: 'https://github.com/veodyn/veodyn-ce' },
            { label: 'License (AGPL-3.0)', href: 'https://www.gnu.org/licenses/agpl-3.0.html' },
            { label: 'veodyn.com', href: 'https://veodyn.com/' },
          ],
        },
      ],
      copyright: `Copyright © ${new Date().getFullYear()} Veodyn.`,
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
      additionalLanguages: ['bash', 'python', 'sql', 'yaml'],
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
