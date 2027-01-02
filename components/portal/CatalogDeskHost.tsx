'use client';

import { CatalogDesk } from '@/components/portal/CatalogDesk';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { AbuseMitigationsConsole } from '@/components/portal/desks/abuse-mitigationsConsole';
import { AbuseNotificationsConsole } from '@/components/portal/desks/abuse-notificationsConsole';
import { AbuseReportsConsole } from '@/components/portal/desks/abuse-reportsConsole';
import { AbuseSubmitConsole } from '@/components/portal/desks/abuse-submitConsole';
import { AccessSettingsConsole } from '@/components/portal/desks/access-settingsConsole';
import { AgentsConsole } from '@/components/portal/desks/agentsConsole';
import { AiSearchConsole } from '@/components/portal/desks/ai-searchConsole';
import { ApiShieldConsole } from '@/components/portal/desks/api-shieldConsole';
import { ApiTokensConsole } from '@/components/portal/desks/api-tokensConsole';
import { ArgoConsole } from '@/components/portal/desks/argoConsole';
import { ArtifactsConsole } from '@/components/portal/desks/artifactsConsole';
import { AuditLogConsole } from '@/components/portal/desks/audit-logConsole';
import { BotsConsole } from '@/components/portal/desks/botsConsole';
import { BrowserIsolationConsole } from '@/components/portal/desks/browser-isolationConsole';
import { BrowserRunConsole } from '@/components/portal/desks/browser-runConsole';
import { CacheRulesConsole } from '@/components/portal/desks/cache-rulesConsole';
import { CasbConsole } from '@/components/portal/desks/casbConsole';
import { CustomHostnamesConsole } from '@/components/portal/desks/custom-hostnamesConsole';
import { D1Console } from '@/components/portal/desks/d1Console';
import { DashboardsConsole } from '@/components/portal/desks/dashboardsConsole';
import { DdosConsole } from '@/components/portal/desks/ddosConsole';
import { DexConsole } from '@/components/portal/desks/dexConsole';
import { DlpConsole } from '@/components/portal/desks/dlpConsole';
import { DurableObjectsConsole } from '@/components/portal/desks/durable-objectsConsole';
import { EntAuditConsole } from '@/components/portal/desks/ent-auditConsole';
import { EntConfigConsole } from '@/components/portal/desks/ent-configConsole';
import { EntNetworkConsole } from '@/components/portal/desks/ent-networkConsole';
import { EntRulesConsole } from '@/components/portal/desks/ent-rulesConsole';
import { EntSlaConsole } from '@/components/portal/desks/ent-slaConsole';
import { EntSupportConsole } from '@/components/portal/desks/ent-supportConsole';
import { EntZtConsole } from '@/components/portal/desks/ent-ztConsole';
import { GatewayConsole } from '@/components/portal/desks/gatewayConsole';
import { HyperdriveConsole } from '@/components/portal/desks/hyperdriveConsole';
import { ImagesConsole } from '@/components/portal/desks/imagesConsole';
import { IntegrationAppsConsole } from '@/components/portal/desks/integration-appsConsole';
import { IpListsConsole } from '@/components/portal/desks/ip-listsConsole';
import { ListsConsole } from '@/components/portal/desks/listsConsole';
import { LoadBalancingConsole } from '@/components/portal/desks/load-balancingConsole';
import { LogExportConsole } from '@/components/portal/desks/log-exportConsole';
import { LogsConsole } from '@/components/portal/desks/logsConsole';
import { MembersConsole } from '@/components/portal/desks/membersConsole';
import { MonetizationAccessConsole } from '@/components/portal/desks/monetization-accessConsole';
import { MonetizationGatewayConsole } from '@/components/portal/desks/monetization-gatewayConsole';
import { MonetizationPoliciesConsole } from '@/components/portal/desks/monetization-policiesConsole';
import { MonetizationSettlementsConsole } from '@/components/portal/desks/monetization-settlementsConsole';
import { NetworkRoutesConsole } from '@/components/portal/desks/network-routesConsole';
import { OssStackConsole } from '@/components/portal/desks/oss-stackConsole';
import { PageShieldConsole } from '@/components/portal/desks/page-shieldConsole';
import { PipelinesConsole } from '@/components/portal/desks/pipelinesConsole';
import { PreferencesConsole } from '@/components/portal/desks/preferencesConsole';
import { ProfileConsole } from '@/components/portal/desks/profileConsole';
import { RateLimitingConsole } from '@/components/portal/desks/rate-limitingConsole';
import { SandboxesConsole } from '@/components/portal/desks/sandboxesConsole';
import { SecretsConsole } from '@/components/portal/desks/secretsConsole';
import { SecurityCenterConsole } from '@/components/portal/desks/security-centerConsole';
import { SharedRulesConsole } from '@/components/portal/desks/shared-rulesConsole';
import { SnippetsConsole } from '@/components/portal/desks/snippetsConsole';
import { SpectrumConsole } from '@/components/portal/desks/spectrumConsole';
import { SpeedConsole } from '@/components/portal/desks/speedConsole';
import { SslConsole } from '@/components/portal/desks/sslConsole';
import { StreamConsole } from '@/components/portal/desks/streamConsole';
import { TemplatesConsole } from '@/components/portal/desks/templatesConsole';
import { ThreatEventsConsole } from '@/components/portal/desks/threat-eventsConsole';
import { ThreatIndicatorsConsole } from '@/components/portal/desks/threat-indicatorsConsole';
import { ThreatReportsConsole } from '@/components/portal/desks/threat-reportsConsole';
import { ThreatRequirementsConsole } from '@/components/portal/desks/threat-requirementsConsole';
import { TracesConsole } from '@/components/portal/desks/tracesConsole';
import { TurnstileConsole } from '@/components/portal/desks/turnstileConsole';
import { VectorizeConsole } from '@/components/portal/desks/vectorizeConsole';
import { WaitingRoomConsole } from '@/components/portal/desks/waiting-roomConsole';
import { WanConsole } from '@/components/portal/desks/wanConsole';
import { WebhooksConsole } from '@/components/portal/desks/webhooksConsole';
import { WorkersAiConsole } from '@/components/portal/desks/workers-aiConsole';
import { WorkflowsConsole } from '@/components/portal/desks/workflowsConsole';

type ConsoleProps = { leaf?: string };

const CONSOLES: Record<string, (props: ConsoleProps) => JSX.Element> = {
  'custom-hostnames': CustomHostnamesConsole,
  logs: LogsConsole,
  traces: TracesConsole,
  dashboards: DashboardsConsole,
  'durable-objects': DurableObjectsConsole,
  workflows: WorkflowsConsole,
  'browser-run': BrowserRunConsole,
  sandboxes: SandboxesConsole,
  'workers-ai': WorkersAiConsole,
  'ai-search': AiSearchConsole,
  vectorize: VectorizeConsole,
  agents: AgentsConsole,
  secrets: SecretsConsole,
  pipelines: PipelinesConsole,
  artifacts: ArtifactsConsole,
  d1: D1Console,
  hyperdrive: HyperdriveConsole,
  images: ImagesConsole,
  stream: StreamConsole,
  gateway: GatewayConsole,
  dex: DexConsole,
  casb: CasbConsole,
  dlp: DlpConsole,
  'browser-isolation': BrowserIsolationConsole,
  'load-balancing': LoadBalancingConsole,
  spectrum: SpectrumConsole,
  wan: WanConsole,
  'network-routes': NetworkRoutesConsole,
  ddos: DdosConsole,
  bots: BotsConsole,
  turnstile: TurnstileConsole,
  ssl: SslConsole,
  'page-shield': PageShieldConsole,
  'api-shield': ApiShieldConsole,
  'rate-limiting': RateLimitingConsole,
  'security-center': SecurityCenterConsole,
  'abuse-reports': AbuseReportsConsole,
  'abuse-submit': AbuseSubmitConsole,
  'abuse-mitigations': AbuseMitigationsConsole,
  'abuse-notifications': AbuseNotificationsConsole,
  'monetization-gateway': MonetizationGatewayConsole,
  'monetization-policies': MonetizationPoliciesConsole,
  'monetization-settlements': MonetizationSettlementsConsole,
  'monetization-access': MonetizationAccessConsole,
  'threat-events': ThreatEventsConsole,
  'threat-indicators': ThreatIndicatorsConsole,
  'threat-reports': ThreatReportsConsole,
  'threat-requirements': ThreatRequirementsConsole,
  speed: SpeedConsole,
  'cache-rules': CacheRulesConsole,
  'waiting-room': WaitingRoomConsole,
  argo: ArgoConsole,
  snippets: SnippetsConsole,
  lists: ListsConsole,
  'ip-lists': IpListsConsole,
  'shared-rules': SharedRulesConsole,
  templates: TemplatesConsole,
  webhooks: WebhooksConsole,
  'log-export': LogExportConsole,
  'audit-log': AuditLogConsole,
  preferences: PreferencesConsole,
  profile: ProfileConsole,
  members: MembersConsole,
  'api-tokens': ApiTokensConsole,
  'access-settings': AccessSettingsConsole,
  'integration-apps': IntegrationAppsConsole,
  'oss-stack': OssStackConsole,
  'ent-zt': EntZtConsole,
  'ent-rules': EntRulesConsole,
  'ent-network': EntNetworkConsole,
  'ent-sla': EntSlaConsole,
  'ent-audit': EntAuditConsole,
  'ent-support': EntSupportConsole,
  'ent-config': EntConfigConsole,
};

const INVENTORY_SKU_NOTE =
  'This catalog desk has no dedicated plan SKU. Saved rows stay inventory. Writes need a paid cloud plan on the account.';

export function CatalogDeskHost({ id, leaf }: { id: string; leaf?: string }) {
  const Console = CONSOLES[id];
  const inventoryOnly = !catalogServiceById(id)?.existingDesk;
  const note = inventoryOnly ? (
    <p className="text-xs text-text-muted-v4">{INVENTORY_SKU_NOTE}</p>
  ) : null;
  if (!Console) {
    return (
      <div className="space-y-4">
        <DeskWorkflow deskId={id} leaf={leaf} />
        {note}
        <CatalogDesk id={id} leaf={leaf} />
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <DeskWorkflow deskId={id} leaf={leaf} />
      {note}
      <Console leaf={leaf} />
    </div>
  );
}
