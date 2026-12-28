import { createFileRoute } from '@tanstack/react-router'
import { Bot, Key, MessageSquare, Eye, Gauge } from 'lucide-react'
import { getAdminAiSettings, getAiUsageStats } from '@/lib/admin-ai-agent.functions'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConnectionSection } from '@/components/admin/ai-agent/connection-section'
import { BehaviorSection } from '@/components/admin/ai-agent/behavior-section'
import { VisibilitySection } from '@/components/admin/ai-agent/visibility-section'
import { RateLimitsSection } from '@/components/admin/ai-agent/rate-limits-section'
import { useHasRole } from '@/components/admin/require-role'
import { requirePageRole } from '@/lib/page-role'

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
    <div className="flex flex-1 flex-col overflow-y-auto">
      <div className="shrink-0 border-b border-border px-8 py-5">
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-lg bg-brand/10">
            <Bot className="size-4 text-brand" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              AI Agent
            </h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Configure the conversational AI assistant for nod creation and gift recommendations
            </p>
          </div>
        </div>
      </div>

      <div className="flex-1 px-8 py-6">
        <Tabs defaultValue={isSuperAdmin ? 'connection' : 'behavior'}>
          <TabsList className="mb-6">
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
    </div>
  )
}
