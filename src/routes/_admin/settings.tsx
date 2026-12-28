import { createFileRoute } from '@tanstack/react-router'
import { SlidersHorizontal, ToggleLeft } from 'lucide-react'
import {
  getAdminSettingsData,
  getPlatformSettings,
  getFeatureFlags,
} from '@/lib/admin-settings.functions'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CountBadge } from '@/components/admin/count-badge'
import { PlatformSettingsSection } from '@/components/admin/settings/platform-settings-section'
import { FeatureFlagsSection } from '@/components/admin/settings/feature-flags-section'
import { SmtpSection } from '@/components/admin/settings/smtp-section'
import { TemplatesSection } from '@/components/admin/settings/templates-section'
import { useHasRole } from '@/components/admin/require-role'
import { requirePageRole } from '@/lib/page-role'

export const Route = createFileRoute('/_admin/settings')({
  beforeLoad: ({ context }) => requirePageRole(context.user.adminRole, 'admin'),
  loader: async () => {
    const [emailData, settings, flags] = await Promise.all([
      getAdminSettingsData(),
      getPlatformSettings(),
      getFeatureFlags(),
    ])
    return { ...emailData, settings, flags }
  },
  component: SettingsPage,
})

function SettingsPage() {
  const { smtpConfig, hasEnvFallback, sesRegion, templates, settings, flags } =
    Route.useLoaderData()
  const isSuperAdmin = useHasRole('super_admin')

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <div className="shrink-0 border-b border-border px-8 py-5">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          System Configuration
        </h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Manage platform settings, feature flags, and email delivery
        </p>
      </div>

      <div className="flex-1 px-8 py-6">
        <Tabs defaultValue="settings">
          <TabsList className="mb-6">
            <TabsTrigger value="settings">
              <SlidersHorizontal className="mr-1.5 size-3.5" />
              Platform Settings
              <CountBadge count={settings.length} />
            </TabsTrigger>
            <TabsTrigger value="flags">
              <ToggleLeft className="mr-1.5 size-3.5" />
              Feature Flags
              <CountBadge count={flags.length} />
            </TabsTrigger>
            {isSuperAdmin && <TabsTrigger value="smtp">Email Delivery</TabsTrigger>}
            <TabsTrigger value="templates">
              Email Templates
              <CountBadge count={templates.length} />
            </TabsTrigger>
          </TabsList>

          <TabsContent value="settings">
            <PlatformSettingsSection items={settings} canEdit={isSuperAdmin} />
          </TabsContent>

          <TabsContent value="flags">
            <FeatureFlagsSection items={flags} />
          </TabsContent>

          {isSuperAdmin && (
            <TabsContent value="smtp">
              <SmtpSection
                initialConfig={smtpConfig}
                hasEnvFallback={hasEnvFallback}
                sesRegion={sesRegion}
              />
            </TabsContent>
          )}

          <TabsContent value="templates">
            <TemplatesSection items={templates} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
