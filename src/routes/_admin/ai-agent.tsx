import { createFileRoute } from '@tanstack/react-router'
import { Key, MessageSquare, Eye, Gauge } from 'lucide-react'
import { getAdminAiSettings, getAiUsageStats } from '@/lib/admin-ai-agent.functions'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConnectionSection } from '@/components/admin/ai-agent/connection-section'
import { BehaviorSection } from '@/components/admin/ai-agent/behavior-section'
import { VisibilitySection } from '@/components/admin/ai-agent/visibility-section'
import { RateLimitsSection } from '@/components/admin/ai-agent/rate-limits-section'
import { useHasRole } from '@/components/admin/require-role'
import { requirePageRole } from '@/lib/page-role'
import { Page, PageHeader } from '@/components/admin/page'

export const Route = createFileRoute('/_admin/ai-agent')({
  beforeLoad: ({ context }) => requirePageRole(context.user.adminRole, 'admin'),
  loader: async () => {
    const [settings, usageStats] = await Promise.all([
      getAdminAiSettings(),
      getAiUsageStats(),
    ])
    return { settings, usageStats }
  },
  component: AiAgentPage,
})

function AiAgentPage() {
  const { settings, usageStats } = Route.useLoaderData()
  const isSuperAdmin = useHasRole('super_admin')

  return (
    <Page>
      <PageHeader
        title="AI agent"
        description="The chat assistant that helps people write nods and choose gifts"
      />

      <div className="mt-6">
        <Tabs defaultValue={isSuperAdmin ? 'connection' : 'behavior'}>
          <TabsList variant="line">
            {isSuperAdmin && (
              <TabsTrigger value="connection">
                <Key className="mr-1.5 size-3.5" />
                Connection
              </TabsTrigger>
            )}
            <TabsTrigger value="behavior">
              <MessageSquare className="mr-1.5 size-3.5" />
              Behavior
            </TabsTrigger>
            <TabsTrigger value="visibility">
              <Eye className="mr-1.5 size-3.5" />
              Visibility
            </TabsTrigger>
            <TabsTrigger value="limits">
              <Gauge className="mr-1.5 size-3.5" />
              Rate Limits
            </TabsTrigger>
          </TabsList>

          {isSuperAdmin && (
            <TabsContent value="connection">
              <ConnectionSection settings={settings} />
            </TabsContent>
          )}

          <TabsContent value="behavior">
            <BehaviorSection settings={settings} />
          </TabsContent>

          <TabsContent value="visibility">
            <VisibilitySection settings={settings} />
          </TabsContent>

          <TabsContent value="limits">
            <RateLimitsSection settings={settings} usageStats={usageStats} />
          </TabsContent>
        </Tabs>
      </div>
    </Page>
  )
}
